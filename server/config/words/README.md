# Word lists for POST /decode

`en.txt` and `pl.txt` hold one lowercase word per line, most frequent first. `POST /decode` looks up the words that fit the letters typed on the watch and lets the model pick a phrase from them.

Source: [FrequencyWords](https://github.com/hermitdave/FrequencyWords) by Hermit Dave, files `content/2018/en/en_50k.txt` and `content/2018/pl/pl_50k.txt`, built from [OpenSubtitles 2018](https://opus.nlpl.eu/OpenSubtitles2018.php). Changes: the counts were removed, words were lowercased, duplicates were dropped and words with characters outside the Latin alphabet and Polish letters were left out.

These two lists are licensed under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/), like the source. The rest of the repository keeps its own [MIT license](../../../LICENSE).
