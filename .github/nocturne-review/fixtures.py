import array
import math
import pathlib
import sys
import wave

directory = pathlib.Path(sys.argv[1])
directory.mkdir(parents=True, exist_ok=True)
for name, frequency, level in [('low', 95, .09), ('high', 6800, .63), ('microphone', 310, .35)]:
    sample_rate = 48000
    samples = array.array('h', (int(32767 * level * math.sin(2 * math.pi * frequency * i / sample_rate)
                              * (.82 + .18 * math.sin(2 * math.pi * 2.3 * i / sample_rate))) for i in range(sample_rate * 4)))
    with wave.open(str(directory / (name + '.wav')), 'wb') as sound:
        sound.setparams((1, 2, sample_rate, len(samples), 'NONE', 'not compressed'))
        sound.writeframes(samples.tobytes())
