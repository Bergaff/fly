# Повторение FlyBrain AI 0.1

Для просмотра достаточно [brain.html](brain.html). В облаке проверен Chromium под Linux с отключённой сетью на широком экране и при ширине 360 пикселей. Запуск OPEN-BRAIN.bat под Windows не проверялся.

Расчёт выполнен в Linux на CPU с Node.js 24.22.3. Для запуска со встроенными весами дополнительные библиотеки не нужны. Нужна полная копия репозитория, включая соседние fly-memory, fly-recall, fly-plasticity и fly-trust. Запуск из fly-brain. Команды для Linux сохраняют проверочные копии отдельно.

```sh
node test.js
node stats.js
mkdir -p local
node run.js > local/results.json
node transfer.js > local/transfer.json
node build.js local/brain.html
cmp results.json local/results.json
cmp transfer.json local/transfer.json
cmp brain.html local/brain.html
```

[План](PLAN.md) закреплён в коммите 9187fc8, [дополнительный план](TRANSFER.md) в 11d2c79. Потоки создаются в stream.js. В results.json записаны версия Node, хэши модели, потоков и ответов, разборы, счётчики и траектории доверия. Повторный запуск дал идентичный файл. При другой версии среды байты могут отличаться.

Для переобучения анализатора использованы Python 3.12.14 и PyTorch 2.8.0+cpu. Все обучающие примеры создаёт train.py из обучающей части patterns.json. Последний шаг обучения фиксирован. Запуск в отдельной директории позволяет сравнить результат без изменения встроенной модели.

```sh
mkdir -p local
cp train.py patterns.json local/
(cd local && python train.py)
cmp reader.json local/reader.json
```

При повторном обучении в той же среде веса совпали побайтово. SHA-256 reader.json равен `5243ed9e365feee670504e75f75e09c1fac6caf9f730fb4fcbe14718eb32a20e`. SHA-256 results.json равен `1739e237ec7ab671b5d88c4b9d25a971821dda7068feec5b1071b0aafc67dff9`.

Тесты сравнивают выход анализатора с эталонными числами PyTorch, проверяют задержку обратной связи, повторяют первый поток без эталонных мест и служебной разметки, пересчитывают дополнительную проверку и сверяют встроенные данные страницы. Для необязательной проверки интерфейса нужны Playwright и Chromium. При установленном системном браузере команда имеет вид `CHROMIUM=/usr/bin/chromium node browser-test.js`.
