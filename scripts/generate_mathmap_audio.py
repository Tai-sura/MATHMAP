"""Synthesize 38.000s 128 BPM dark-synth cinema + beat-synced SFX for HKDSE MathMap Reel."""
import array
import math
import os
import random
import wave

SR = 48000
DUR = 38.000
N = int(round(SR * DUR))

rng = random.Random(20261214)
bufL = [0.0] * N
bufR = [0.0] * N


def add_stereo(t_start, mono_sig, gain=0.35, pan=0.0):
    i0 = int(round(t_start * SR))
    if i0 >= N:
        return
    l_g = gain * math.cos((pan + 1.0) * math.pi * 0.25)
    r_g = gain * math.sin((pan + 1.0) * math.pi * 0.25)
    for k, v in enumerate(mono_sig):
        idx = i0 + k
        if 0 <= idx < N:
            bufL[idx] += v * l_g
            bufR[idx] += v * r_g


def warm_pad_seg(t_start, dur, freqs, gain=0.26, fade_in=0.9, fade_out=1.1):
    cnt = int(round(dur * SR))
    i0 = int(round(t_start * SR))
    inv_n = 1.0 / max(1.0, len(freqs) * 0.72)
    two_pi = 2.0 * math.pi
    for k in range(cnt):
        idx = i0 + k
        if idx >= N:
            break
        t = k / SR
        env = 1.0
        if t < fade_in:
            env *= math.sin((t / fade_in) * math.pi * 0.5)
        if t > dur - fade_out:
            rem = max(0.0, (dur - t) / fade_out)
            env *= math.sin(rem * math.pi * 0.5)
        l_acc = 0.0
        r_acc = 0.0
        for fi, f in enumerate(freqs):
            w = 1.0 / (1.0 + 0.35 * fi)
            d = 0.0020 if (fi % 2 == 0) else -0.0020
            l_acc += w * math.sin(two_pi * f * (1.0 + d) * t)
            r_acc += w * math.sin(two_pi * f * (1.0 - d) * t)
        bufL[idx] += l_acc * inv_n * env * gain
        bufR[idx] += r_acc * inv_n * env * gain


def kick_pulse():
    dur = 0.22
    cnt = int(round(SR * dur))
    out = [0.0] * cnt
    phase = 0.0
    for i in range(cnt):
        t = i / SR
        f = 138.0 * math.exp(-26.0 * t) + 46.0
        phase += 2.0 * math.pi * f / SR
        out[i] = math.sin(phase) * math.exp(-13.0 * t) * (1.0 - math.exp(-420.0 * t))
    return out


def hihat_tick():
    dur = 0.06
    cnt = int(round(SR * dur))
    out = [0.0] * cnt
    prev = 0.0
    for i in range(cnt):
        t = i / SR
        x = rng.gauss(0.0, 0.34)
        hp = x - 0.82 * prev
        prev = x
        out[i] = hp * math.exp(-62.0 * t)
    return out


def crystal_bell(freq, dur=0.78, decay=5.0):
    cnt = int(round(SR * dur))
    out = [0.0] * cnt
    two_pi = 2.0 * math.pi
    for i in range(cnt):
        t = i / SR
        s = (
            math.sin(two_pi * freq * t)
            + 0.40 * math.sin(two_pi * (freq * 2.0) * t)
            + 0.16 * math.sin(two_pi * (freq * 3.01) * t)
        )
        out[i] = s * math.exp(-decay * t) * (1.0 - math.exp(-340.0 * t))
    return out


def deep_swell(dur=1.45, base_f=46.0):
    cnt = int(round(SR * dur))
    out = [0.0] * cnt
    phase = 0.0
    for i in range(cnt):
        t = i / SR
        f = 96.0 * math.exp(-3.0 * t) + base_f
        phase += 2.0 * math.pi * f / SR
        out[i] = math.sin(phase) * math.exp(-2.2 * t) * (1.0 - math.exp(-110.0 * t))
    return out


def swoosh(f0=220.0, f1=1080.0, dur=0.95):
    cnt = int(round(SR * dur))
    out = [0.0] * cnt
    phase = 0.0
    lp = 0.0
    for i in range(cnt):
        t = i / SR
        u = t / dur
        f = f0 + (f1 - f0) * (u ** 1.45)
        phase += 2.0 * math.pi * f / SR
        env = math.sin(math.pi * u) ** 1.25
        lp = 0.85 * lp + 0.15 * rng.gauss(0.0, 0.18)
        out[i] = (math.sin(phase) * 0.34 + lp) * env
    return out


def trap_buzz():
    dur = 0.45
    cnt = int(round(SR * dur))
    out = [0.0] * cnt
    for i in range(cnt):
        t = i / SR
        s = math.sin(2.0 * math.pi * 195.0 * t) + 0.65 * math.sin(2.0 * math.pi * 207.0 * t)
        out[i] = s * math.exp(-6.5 * t) * (1.0 - math.exp(-260.0 * t))
    return out


# 1. Harmonic Pads: D minor (0..10s) -> F major (9..19s) -> Gm/Bb (18..28s) -> Asus4/Dmaj (27..38s)
warm_pad_seg(0.0, 10.5, [73.42, 110.00, 146.83, 174.61, 220.00], gain=0.27, fade_in=0.35, fade_out=1.2)
warm_pad_seg(9.0, 10.5, [87.31, 130.81, 174.61, 220.00], gain=0.26, fade_in=1.2, fade_out=1.2)
warm_pad_seg(18.0, 10.5, [58.27, 98.00, 146.83, 174.61, 220.00], gain=0.28, fade_in=1.2, fade_out=1.2)
warm_pad_seg(27.0, 11.0, [73.42, 110.00, 146.83, 185.00, 220.00, 293.66], gain=0.32, fade_in=1.1, fade_out=1.0)

# 2. 128 BPM Pulse Grid (drop out briefly at Act 5 reveal 31.6..32.2s)
beat = 60.0 / 128.0  # 0.46875s
k_sig = kick_pulse()
h_sig = hihat_tick()
t_b = 0.0
b_idx = 0
while t_b < 37.2:
    if not (31.5 < t_b < 32.3):
        add_stereo(t_b, k_sig, gain=0.23 if t_b < 2.8 else 0.29, pan=0.0)
    if t_b + beat * 0.5 < 37.2:
        add_stereo(t_b + beat * 0.5, h_sig, gain=0.14, pan=0.18 if b_idx % 2 == 0 else -0.18)
    t_b += beat
    b_idx += 1

# 3. Act 1 (0..5s): Simultaneous intersection + cosmos pull-back
add_stereo(1.60, crystal_bell(880.00, 0.85, 4.6), gain=0.32, pan=0.05)
add_stereo(2.85, deep_swell(1.45, 46.0), gain=0.38, pan=0.0)

# 4. Act 2 (5..14s): Vertex shift + Transform red/gold + Log-Log morph upward glide
add_stereo(6.00, crystal_bell(587.33, 0.80, 5.0), gain=0.28, pan=-0.12)
add_stereo(8.30, trap_buzz(), gain=0.26, pan=-0.22)
add_stereo(9.40, crystal_bell(1046.50, 0.90, 4.5), gain=0.32, pan=0.16)
add_stereo(11.10, swoosh(240.0, 1180.0, 1.35), gain=0.30, pan=0.0)
add_stereo(12.50, crystal_bell(1174.66, 0.85, 4.4), gain=0.26, pan=0.12)

# 5. Act 3 (14..23s): Strobe locus ticks + red circle warning + Delta=0 tangency chime
for idx in range(7):
    add_stereo(14.40 + idx * 0.45, crystal_bell(659.25 + idx * 55.0, 0.42, 6.8), gain=0.18, pan=-0.25 + idx * 0.08)
add_stereo(19.20, trap_buzz(), gain=0.25, pan=-0.18)
add_stereo(21.10, crystal_bell(1318.51, 1.05, 4.0), gain=0.34, pan=0.14)

# 6. Act 4 (23..30.5s): 4-Centre ascending quartet + obtuse drag swell + Euler chime
for idx, fq in enumerate([523.25, 659.25, 783.99, 987.77]):
    add_stereo(23.20 + idx * 0.92, crystal_bell(fq, 0.80, 4.8), gain=0.25, pan=-0.24 + idx * 0.16)
add_stereo(27.00, deep_swell(1.30, 48.0), gain=0.34, pan=0.0)
add_stereo(28.40, crystal_bell(1174.66, 1.00, 4.2), gain=0.30, pan=0.12)

# 7. Act 5 (30.5..38.0s): Cosmos return + 6 Bento pops + CTA resonant chord
add_stereo(30.60, swoosh(280.0, 960.0, 1.1), gain=0.26, pan=0.0)
bento_notes = [587.33, 659.25, 739.99, 880.00, 987.77, 1174.66]
for idx, fq in enumerate(bento_notes):
    add_stereo(32.20 + idx * 0.36, crystal_bell(fq, 0.85, 4.4), gain=0.24, pan=-0.35 + idx * 0.14)

add_stereo(35.00, crystal_bell(587.33, 2.8, 2.0), gain=0.28, pan=-0.2)
add_stereo(35.02, crystal_bell(880.00, 2.8, 2.0), gain=0.26, pan=0.2)
add_stereo(35.04, crystal_bell(1174.66, 2.9, 1.9), gain=0.25, pan=0.0)

peak = max(
    max((abs(v) for v in bufL), default=0.0),
    max((abs(v) for v in bufR), default=0.0),
    1e-6,
)
scale = 0.84 / peak
fade_in = int(0.06 * SR)
fade_out = int(0.45 * SR)
interleaved = array.array('h')
for i in range(N):
    env = 1.0
    if i < fade_in:
        env *= i / fade_in
    if i >= N - fade_out:
        env *= max(0.0, (N - i) / fade_out)
    l_s = max(-1.0, min(1.0, bufL[i] * scale * env))
    r_s = max(-1.0, min(1.0, bufR[i] * scale * env))
    interleaved.append(int(round(l_s * 32767.0)))
    interleaved.append(int(round(r_s * 32767.0)))

out_dir = os.path.join(os.path.dirname(__file__), '..', 'assets')
os.makedirs(out_dir, exist_ok=True)
out_wav = os.path.abspath(os.path.join(out_dir, 'mathmap_reel_sfx.wav'))
with wave.open(out_wav, 'wb') as wf:
    wf.setnchannels(2)
    wf.setsampwidth(2)
    wf.setframerate(SR)
    wf.writeframes(interleaved.tobytes())

print(f'Generated 38s MathMap Audio: {out_wav} ({DUR:.3f}s, {N} samples, peak={peak:.3f})')
