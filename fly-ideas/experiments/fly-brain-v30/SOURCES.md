# Источники и изменения

**Новости.** Lidia Pivovarova, Ekaterina Pronoza, Elena Yagunova, Anton Pronoza. ParaPhraser: Russian paraphrase corpus and shared task, AINL, 2017, pp. 211–225. Использована [версия merionum/ru_paraphraser](https://huggingface.co/datasets/merionum/ru_paraphraser/tree/43265056790b8f7c59e0139acb4be0a8dad2c8f4), указанная в [карточке](https://huggingface.co/datasets/merionum/ru_paraphraser/blob/43265056790b8f7c59e0139acb4be0a8dad2c8f4/README.md) лицензия MIT. Из файлов train.jsonl и test.jsonl взяты строки с классами 1 и −1. Автоматически собранная часть Plus не использовалась. Сортировка по SHA-256 от fly30/ и идентификатора пары, фильтрация по длине и уникальности, сохранение исходных строк с удалением внешних пробелов и номера пары. 640 фоновых заголовков каждого пула взяты из других строк train. Значения и искажения назначены в этом эксперименте. Новостные заголовки не проверялись на фактическую достоверность и используются только для поиска.

**Вопросы о документах.** Созданы для эксперимента генератором task.js. Перефразировки написаны вручную как шаблоны, проекты и значения вымышлены. Одно и то же условие сравнения строк используется в обоих доменах.

**Коннектом.** [MaleCNS v1.0, Janelia Research Campus](https://male-cns.janelia.org/download/) по [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). [Ранее подготовленный двоичный граф](../fly-memory/README.md) ALPN → KC. Входы и выбор активных клеток искусственные, алгоритм выбора и перестановка взяты из [2.0](../fly-brain-v20/study.js). Сеть free использует только размеры для сопоставимости.

## MIT License · ParaPhraser

Copyright (c) ParaPhraser contributors

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
