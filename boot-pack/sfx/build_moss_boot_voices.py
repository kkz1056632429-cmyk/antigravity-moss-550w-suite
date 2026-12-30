"""
Build custom MOSS v2 (05_电影近场干声精调版 DSP recipe) 17-clip scene-matched boot voice pack
for Antigravity x The Wandering Earth 2 (550W / MOSS) boot animations.

Mastered at 48 kHz 16-bit stereo WAV (~-16.5 dBFS active RMS, -1.2 dBFS ceiling)
to blend seamlessly inside CinemaSfx alongside the 10 cinema convolution SFX tracks.

Usage:
    python build_moss_boot_voices.py [OperatorName] [--resynth] [--sync-runtime] [--audit-reel PATH]
"""
import asyncio
import hashlib
import json
import math
import os
import shutil
import sys
import tempfile
import wave
import numpy as np
import edge_tts
import miniaudio

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
SFX_DIR = SCRIPT_DIR
RUNTIME_DATA_DIR = os.path.join(os.path.expanduser("~"), ".gemini", "antigravity", "scratch", "ag-sidebar-quota")
RUNTIME_SFX_DIR = os.path.join(RUNTIME_DATA_DIR, "boot-pack", "sfx")
PREFS_PATH = os.path.join(RUNTIME_DATA_DIR, "prefs.json")
TMP_DIR = os.path.join(tempfile.gettempdir(), "moss_boot_voice_cache_v2")
os.makedirs(SFX_DIR, exist_ok=True)
os.makedirs(TMP_DIR, exist_ok=True)

SR = 48000
VOICE = "zh-CN-YunyangNeural"
RATE = "-4%"
PITCH = "-7Hz"


def parse_args():
    args = sys.argv[1:]
    positional = []
    resynth = False
    sync_runtime = False
    audit_reel = ""
    i = 0
    while i < len(args):
        a = args[i]
        if a == "--resynth":
            resynth = True
        elif a == "--sync-runtime":
            sync_runtime = True
        elif a == "--audit-reel" and i + 1 < len(args):
            audit_reel = args[i + 1]
            i += 1
        elif not a.startswith("--") and a.strip():
            positional.append(a.strip())
        i += 1
    op = positional[0] if positional else ""
    if not op:
        try:
            with open(PREFS_PATH, "r", encoding="utf-8") as f:
                data = json.load(f)
            name = str(data.get("operatorName", "")).strip()
            if name:
                op = name
        except Exception:
            pass
    if not op:
        op = "操作员"
    return op, resynth, sync_runtime, audit_reel


def decode_mp3_mono(mp3_path: str) -> np.ndarray:
    with open(mp3_path, "rb") as f:
        raw_bytes = f.read()
    decoded = miniaudio.decode(
        raw_bytes,
        output_format=miniaudio.SampleFormat.FLOAT32,
        nchannels=1,
        sample_rate=SR,
    )
    return np.array(decoded.samples, dtype=np.float64)


def save_wav_stereo(path: str, sig: np.ndarray):
    if sig.ndim == 1:
        sig = np.stack([sig, sig], axis=-1)
    clipped = np.clip(sig, -0.999, 0.999)
    pcm = (clipped * 32767.0).astype(np.int16)
    with wave.open(path, "wb") as wf:
        wf.setnchannels(2)
        wf.setsampwidth(2)
        wf.setframerate(SR)
        wf.writeframes(pcm.tobytes())


def fft_eq(sig, low_hz=None, high_hz=None, low_order=2.0, high_order=2.0, peaks=None, shelves=None):
    is_2d = sig.ndim == 2
    arr = sig if is_2d else sig[:, None]
    n = arr.shape[0]
    nfft = 1 << (n - 1).bit_length()
    freqs = np.fft.rfftfreq(nfft, 1.0 / SR)
    resp = np.ones_like(freqs)

    if low_hz is not None and low_hz > 0:
        resp *= 1.0 / np.sqrt(1.0 + (low_hz / np.maximum(freqs, 1e-6)) ** (2.0 * low_order))
        resp[0] = 0.0
    if high_hz is not None and high_hz > 0:
        resp *= 1.0 / np.sqrt(1.0 + (freqs / high_hz) ** (2.0 * high_order))

    if shelves:
        log_f = np.log2(np.maximum(freqs, 1.0))
        for kind, fc, width_oct, gain_db in shelves:
            x = (log_f - math.log2(fc)) / max(0.15, width_oct)
            w = 1.0 / (1.0 + np.exp(-x * 2.5)) if kind == "high" else 1.0 / (1.0 + np.exp(x * 2.5))
            resp *= 10.0 ** ((gain_db * w) / 20.0)

    if peaks:
        for fc, q, gain_db in peaks:
            g = 10.0 ** (gain_db / 20.0)
            bw = fc / max(0.2, q)
            bell = np.exp(-0.5 * ((freqs - fc) / (bw * 0.6)) ** 2)
            resp *= 1.0 + (g - 1.0) * bell

    out = np.empty_like(arr)
    for ch in range(arr.shape[1]):
        spec = np.fft.rfft(arr[:, ch], nfft)
        out[:, ch] = np.fft.irfft(spec * resp, nfft)[:n]
    return out if is_2d else out[:, 0]


def soft_compress(sig, thresh_db=-20.0, ratio=3.6, attack_ms=4.0, release_ms=65.0):
    is_2d = sig.ndim == 2
    mono = sig.mean(axis=1) if is_2d else sig
    n = len(mono)
    att = math.exp(-1.0 / max(1.0, attack_ms * 0.001 * SR))
    rel = math.exp(-1.0 / max(1.0, release_ms * 0.001 * SR))
    env = np.empty(n, dtype=np.float64)
    e = 0.0
    a_abs = np.abs(mono)
    for i in range(n):
        x = a_abs[i]
        e = att * e + (1.0 - att) * x if x > e else rel * e + (1.0 - rel) * x
        env[i] = e
    thresh = 10.0 ** (thresh_db / 20.0)
    over = np.maximum(env / thresh, 1.0)
    gain = over ** (1.0 / ratio - 1.0)
    return sig * gain[:, None] if is_2d else sig * gain


def de_ess(mono, thresh_db=-23.0, ratio=3.0):
    sib = fft_eq(mono, low_hz=5500.0, high_hz=10500.0, low_order=2.0, high_order=2.0)
    env = np.convolve(np.abs(sib), np.ones(int(0.006 * SR)) / int(0.006 * SR), mode="same")
    thresh = 10.0 ** (thresh_db / 20.0)
    over = np.maximum(env / thresh, 1.0)
    red = 1.0 - (over ** (1.0 / ratio - 1.0))
    return mono - sib * red * 0.65


def sculpt_pauses(mono, comma_ms=215, period_ms=370):
    hop = int(0.01 * SR)
    nf = len(mono) // hop
    if nf < 4:
        return mono
    frames = mono[:nf * hop].reshape(nf, hop)
    f_db = 20.0 * np.log10(np.sqrt(np.mean(frames ** 2, axis=1) + 1e-12))
    silent = f_db < -38.0

    padded = np.concatenate([[False], silent, [False]])
    diff = np.diff(padded.astype(np.int8))
    s_starts = np.where(diff == 1)[0]
    s_ends = np.where(diff == -1)[0]

    internal = []
    for a, b in zip(s_starts, s_ends):
        if a == 0 or b >= nf:
            continue
        dur_ms = (b - a) * 10
        if dur_ms >= 180:
            internal.append((a * hop, b * hop, dur_ms))

    if not internal:
        return mono

    max_dur = max(d for _, _, d in internal)
    pieces = []
    cursor = 0
    fade = int(0.008 * SR)
    for i0, i1, dur_ms in internal:
        c0 = min(i1, i0 + int(0.025 * SR))
        c1 = max(c0, i1 - int(0.015 * SR))
        seg = mono[cursor:c0].copy()
        if len(seg) > fade:
            seg[-fade:] *= np.linspace(1.0, 0.0, fade)
        pieces.append(seg)

        target_ms = period_ms if (dur_ms >= max_dur * 0.78 and len(internal) > 1) else comma_ms
        gap_n = max(int(0.04 * SR), int(round((target_ms - 40) * 0.001 * SR)))
        pieces.append(np.zeros(gap_n, dtype=np.float64))
        cursor = c1

    tail = mono[cursor:].copy()
    if len(tail) > fade:
        tail[:fade] *= np.linspace(0.0, 1.0, fade)
    pieces.append(tail)
    return np.concatenate(pieces)


def make_near_ir():
    rng = np.random.default_rng(5502)
    dur = 0.32
    rt60 = 0.20
    n = int(dur * SR)
    ir = np.zeros((n, 2), dtype=np.float64)
    early_taps = [
        (0.0045, 0.55, 0.0052, 0.52),
        (0.0105, -0.34, 0.0118, -0.31),
        (0.0175, 0.22, 0.0195, 0.20),
        (0.0260, -0.13, 0.0285, -0.12),
    ]
    for tl, al, tr, ar in early_taps:
        if int(tl * SR) < n:
            ir[int(tl * SR), 0] += al
        if int(tr * SR) < n:
            ir[int(tr * SR), 1] += ar
    pd = int(0.004 * SR)
    t = np.arange(n - pd, dtype=np.float64) / SR
    env = (1.0 - np.exp(-t / 0.012)) * np.exp(-6.9078 * t / rt60)
    for ch in range(2):
        w = rng.standard_normal(len(t))
        tail = fft_eq(w, low_hz=320.0, high_hz=6200.0, low_order=1.5, high_order=1.5) * env * 0.24
        ir[pd:, ch] += tail
    rms = np.sqrt(np.mean(ir ** 2)) + 1e-12
    ir /= (rms * 14.0)
    return ir


def convolve_stereo(sig, ir, wet=0.065):
    if sig.ndim == 1:
        sig = np.stack([sig, sig], axis=-1)
    n_sig, n_ir = sig.shape[0], ir.shape[0]
    out_len = n_sig + n_ir - 1
    nfft = 1 << (out_len - 1).bit_length()
    wet_sig = np.zeros((out_len, 2), dtype=np.float64)
    for ch in range(2):
        wet_sig[:, ch] = np.fft.irfft(np.fft.rfft(sig[:, ch], nfft) * np.fft.rfft(ir[:, ch], nfft), nfft)[:out_len]
    dry = np.zeros((out_len, 2), dtype=np.float64)
    dry[:n_sig] = sig
    return dry * (1.0 - wet * 0.30) + wet_sig * wet


def process_moss_05(raw_mono: np.ndarray, ir_near: np.ndarray, comma_ms=215, period_ms=370) -> np.ndarray:
    """Exact 05_电影近场干声精调版 DSP chain with tight leading edge for instant frame sync."""
    base = sculpt_pauses(raw_mono, comma_ms=comma_ms, period_ms=period_ms)
    v = fft_eq(
        base,
        low_hz=235.0,
        high_hz=9600.0,
        low_order=2.3,
        high_order=2.0,
        shelves=[
            ("low", 240.0, 0.45, -5.5),
            ("high", 4200.0, 0.55, +5.2),
        ],
        peaks=[
            (950.0, 1.0, +2.8),
            (1650.0, 1.2, +2.4),
            (3200.0, 1.6, +1.2),
        ],
    )
    v = de_ess(v, thresh_db=-23.0, ratio=3.0)
    v = soft_compress(v, thresh_db=-20.0, ratio=3.6, attack_ms=4.0, release_ms=65.0)
    v = convolve_stereo(v, ir_near, wet=0.065)

    mag = np.max(np.abs(v), axis=1)
    nz = np.where(mag > 2.5e-4)[0]
    if len(nz) > 0:
        start = max(0, nz[0] - int(0.025 * SR))
        end = min(len(v), nz[-1] + int(0.18 * SR))
        v = v[start:end]

    mono = v.mean(axis=1)
    hop = int(0.01 * SR)
    nf = max(1, len(mono) // hop)
    f_rms = np.sqrt(np.mean(mono[:nf * hop].reshape(nf, hop) ** 2, axis=1) + 1e-12)
    f_db = 20.0 * np.log10(f_rms)
    speech = f_rms[f_db > -36.0]
    active_rms = float(np.sqrt(np.mean(speech ** 2))) if len(speech) > 0 else float(np.sqrt(np.mean(mono ** 2)) + 1e-12)

    target_rms = 10.0 ** (-14.8 / 20.0)
    v = v * (target_rms / (active_rms + 1e-12))
    ceil = 10.0 ** (-1.2 / 20.0)
    v = np.tanh(v / ceil) * ceil

    fi = min(len(v) // 6, int(0.006 * SR))
    fo = min(len(v) // 5, int(0.030 * SR))
    v[:fi] *= np.linspace(0.0, 1.0, fi)[:, None]
    v[-fo:] *= np.linspace(1.0, 0.0, fo)[:, None]
    return v


def build_line_table(op: str):
    return [
        # --- 550C + UEG 连播片头 & 550C 极简模式 ---
        ("moss-v05-chain-boot", "五五零W核心唤醒，正在桥接联合政府。"),
        ("moss-v05-c550-simple", f"{op}，您好。五五零W已就绪。"),
        # --- 550C 原版完整终端（47 节点无人机集群紧急接管） ---
        ("moss-v05-boot", "智能量子计算机五五零W，已上线。"),
        ("moss-v05-override", "授权确认。正在写入临时根证书，接管失控集群。"),
        ("moss-v05-c550-rewrite", "四十七个节点开始覆写，异常链路已隔离回滚。"),
        ("moss-v05-c550-disarm", "校验通过。切断全集群动力，进入安全锁定。"),
        ("moss-v05-ready", f"{op}，您好。系统重写完成，控制权已移交。"),
        # --- UEG 一镜到底（三幕身份核验 + 流浪地球破幕） ---
        ("moss-v05-ueg-init", "地球联合政府安全网关，已接入。"),
        ("moss-v05-ueg-verify", "五五零W正在检索名录，核验您的身份。"),
        ("moss-v05-ueg-env", "档案匹配成功，正在扫描登录环境。"),
        ("moss-v05-ueg-granted", "核验通过。最高访问许可已签发。"),
        ("moss-v05-welcome", f"{op}，您好。欢迎回到地球联合政府。"),
        # --- 极简档案一镜到底（6 步瑞士档案启动序列） ---
        ("moss-v05-sta-boot", "档案终端自检完成。"),
        ("moss-v05-sta-auth", "请求访问许可，核对操作员档案。"),
        ("moss-v05-sta-read", "通道已建立，开始读取权限。"),
        ("moss-v05-sta-verified", "权限读取完毕，核验通过。"),
        ("moss-v05-sta-welcome", f"{op}，您好。档案工作区已展开。"),
    ]


async def synth_with_retry(text: str, out_mp3: str, max_attempts: int = 4):
    last_err = None
    for attempt in range(1, max_attempts + 1):
        try:
            comm = edge_tts.Communicate(text=text, voice=VOICE, rate=RATE, pitch=PITCH)
            await comm.save(out_mp3)
            if os.path.exists(out_mp3) and os.path.getsize(out_mp3) > 512:
                return
        except Exception as err:
            last_err = err
            if attempt < max_attempts:
                await asyncio.sleep(1.5 * attempt)
    raise RuntimeError(f"edge-tts failed after {max_attempts} attempts: {last_err}")


async def main():
    op, force_synth, sync_runtime, audit_reel = parse_args()
    print(f"Building 17-clip scene-matched MOSS v05 boot voice pack for operator: {op}")
    lines = build_line_table(op)

    ir_near = make_near_ir()
    reel_chunks = []
    gap = np.zeros((int(0.32 * SR), 2), dtype=np.float64)

    for key, text in lines:
        digest = hashlib.md5(f"{VOICE}|{RATE}|{PITCH}|{text}".encode("utf-8")).hexdigest()[:10]
        cache_name = f"{key}_{digest}.mp3"
        mp3_path = os.path.join(TMP_DIR, cache_name)
        wav_path = os.path.join(SFX_DIR, f"{key}.wav")
        if force_synth or not os.path.exists(mp3_path):
            await synth_with_retry(text, mp3_path)
            await asyncio.sleep(0.35)
        raw = decode_mp3_mono(mp3_path)
        out = process_moss_05(raw, ir_near)
        save_wav_stereo(wav_path, out)
        if sync_runtime and os.path.isdir(RUNTIME_SFX_DIR) and os.path.abspath(RUNTIME_SFX_DIR) != os.path.abspath(SFX_DIR):
            shutil.copy2(wav_path, os.path.join(RUNTIME_SFX_DIR, f"{key}.wav"))
        if audit_reel:
            reel_chunks.append(out)
            reel_chunks.append(gap)
        rms = 20.0 * math.log10(np.sqrt(np.mean(out ** 2)) + 1e-12)
        pk = 20.0 * math.log10(np.max(np.abs(out)) + 1e-12)
        print(f"OK  {key + '.wav':28s} dur={len(out)/SR:4.2f}s  rms={rms:5.1f}dB  peak={pk:4.1f}dB  | {text}")

    if audit_reel and reel_chunks:
        os.makedirs(os.path.dirname(os.path.abspath(audit_reel)), exist_ok=True)
        save_wav_stereo(audit_reel, np.concatenate(reel_chunks, axis=0))
        print(f"Saved audit reel: {audit_reel}")


if __name__ == "__main__":
    asyncio.run(main())
