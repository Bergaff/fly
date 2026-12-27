# Как повторить FlyBrain 0.5

Все результаты получены в облаке на CPU, Linux, Node.js v24.22.3. Для работы готового brain.html установка не требуется. Для расчётов нужна копия репозитория с соседними каталогами fly-memory, fly-recall и fly-brain-v3. Выполнять из fly-ideas/experiments/fly-brain-v5.

Протоколы сохранены до соответствующих серий в коммитах `e432be6` ([PLAN.md](PLAN.md)), `4ba3811` ([FOLLOWUP.md](FOLLOWUP.md)) и `113d62b` ([PAIRS.md](PAIRS.md)). Вторая серия спланирована после первой, третья после второй. Выбранные имена и начальные числа приведены в протоколах и коде. У каждой серии фиксированы два рабочих потока Node.js максимум. Один и тот же генератор используется для всех вариантов внутри прогона с раздельными последовательностями для данных и выбора действия.

## Расчёты и сверка

В Bash можно запустить команды ниже. Пишем копии в отдельный каталог. Для побайтного сравнения нужен checkout с LF и та же версия Node.js, её номер входит в отчёты.

```bash
mkdir -p replay
node run.js > replay/results.json
node followup.js > replay/followup.json
node pairs.js > replay/pairs.json
cmp results.json replay/results.json
cmp followup.json replay/followup.json
cmp pairs.json replay/pairs.json
node stats.js
node secondary.js
node test.js
node build.js replay/brain.html
cmp brain.html replay/brain.html
```

[run.js](run.js), [followup.js](followup.js) и [pairs.js](pairs.js) записывают номер потока, SHA-256 сгенерированных эпизодов, SHA-256 весов и все индексы ответов. Порядок задаёт [episodes.js](episodes.js). Для каждого ответа с индексом i верно место key[i % 8], отказ обозначен −1. Веса хэшируются перед тестом и после. В [network.js](network.js) заданы формулы, ограничение активности и обычное перемешивание. Каждая схема обучена заново. По 128 вопросов при фиксированных условиях не означают 128 независимых обучений.

В облаке три повторных расчёта и повторное извлечение графа побайтно совпали с сохранёнными JSON. [test.js](test.js) сверяет степени, отсутствие петель и дублей, сохранение требуемых рёбер, отбор клеток, шаг динамики, выдачу награды, пересчёт 132 096 записанных ответов и повторяет обучение и проверку основной сети потока 5101.

```text
3cde683146ce7f85028a9f44d863ab0cc7fa7ffe70e9a64bb171f96a6f6b0e28  recurrent.json
7cc8d9462e95700b6012507f9b7c471f5f01bccf1f77388f5e64eecc11a911ef  results.json
a8b584642658264e78dfcf1b7a3cb5ecd6fe1b0dfd6c7a2aa9a603a6984eed41  followup.json
f3b71b97127c7176d01c103729923776659dcd3f918b2a4370abfdc5a57ea73b  pairs.json
```

## Откуда берутся рёбра

Готовые графы уже включены. Только для повторного извлечения нужны файлы male.feather, male-weights.feather и nt.feather из [MaleCNS v1.0](https://male-cns.janelia.org/download/), Janelia Research Campus, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Проверяются [хэши исходников](../male-song/prepare.py). Индекс клетки соответствует позиции её body ID в объединении двух списков kc из [graph.json](../fly-memory/graph.json). В targets[i] перечислены получатели сигнала клетки i. Обработка и фильтры описаны в [отчёте](README.md). Использованы Python 3.12, NumPy, PyArrow и SciPy.

```bash
python extract.py /path/to/feather replay/recurrent.json
cmp recurrent.json replay/recurrent.json
```

## Автономная страница

Сборка встраивает код симулятора, оба графа и сводные таблицы без списков ответов. Для проверки интерфейса использованы Playwright 1.62.1 и Chromium 156 в Linux с отключённой сетью. Команда при доступном пакете playwright и системном браузере — `CHROMIUM=/usr/bin/chromium node browser-test.js`. Проверяется содержимое файла в браузере через setContent, ответы для восьми вариантов, переключатели, таблицы и ширина 360 пикселей. Запуск через Windows и BAT не проверен.
