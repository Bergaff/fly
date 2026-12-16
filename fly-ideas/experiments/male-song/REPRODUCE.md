# Повторение расчёта

Для просмотра скачайте view.html и откройте его в современном Chrome или Edge. Подключение к сети не требуется. Таблицы итогов находятся в primary и extension. Индексы от 0 до 2047 локальны для каждой серии. Чтобы получить номер точки в последовательности Sobol, для extension нужно прибавить 2048. Файл cells.csv.gz в каждой папке содержит все номера MaleCNS. При eligible=0 нули означают исключение из поиска. В runs.csv пропуски у остановленных наборов нельзя трактовать как молчание.

## Windows

Результаты уже рассчитаны. Для самостоятельного повторения нужны отдельная среда Python 3.12 с пакетами из requirements.txt и три исходных файла. RUN-SONG.bat ищет local/venv/Scripts/python.exe или использует системную команду python. Папка для исходных данных local или каталог, указанный в MALE_SONG_DATA. Скрипт не обновляет среду FlyGym, не загружает файлы и не отправляет результаты.

Двойной щелчок по RUN-SONG.bat запускает тесты, подготовку графа и обе серии. Итоги появятся в local/report и local/extension. PAUSE-SONG.bat создаёт STOP в local/main и local/more. Остановка при ближайшей границе блока из 16 точек, после подготовки графа. Чтобы продолжить, переименуйте оба STOP и снова запустите RUN-SONG.bat. Блоки записываются через временный файл. Смешивание версий кода и исходных данных блокируется проверкой хэша. При ошибке сохраните старую папку local и используйте новую для чистого запуска. Windows не тестировалась.

## Данные

Источник [Janelia MaleCNS v1.0](https://male-cns.janelia.org/download/). Сохраните файлы под следующими именами без преобразований. Проверяются SHA-256 в prepare.py. Граф строится только по объединению ID двух концов связей traced-only.

* [male.feather](https://storage.googleapis.com/flyem-male-cns/v1.0/connectome-data/flat-connectome/body-annotations-male-cns-v1.0-minconf-0.5.feather) содержит аннотации.
* [male-weights.feather](https://storage.googleapis.com/flyem-male-cns/v1.0/connectome-data/flat-connectome/connectome-weights-male-cns-v1.0-minconf-0.5-traced-only.feather) содержит веса.
* [nt.feather](https://storage.googleapis.com/flyem-male-cns/v1.0/connectome-data/flat-connectome/body-neurotransmitters-male-cns-v1.0.feather) содержит метки медиаторов.

## Воспроизведение в терминале

Запуск из этой папки в отдельном окружении. Эти команды рассчитаны на исходные данные в local. Основная серия в облачной среде была разбита на два процесса с параметрами --shards 2 --shard 0 и --shards 2 --shard 1. Разделение меняет только порядок независимых блоков.

```sh
python -m pip install -r requirements.txt
python test_model.py
python prepare.py local local/brain
python sweep.py local/brain local/main
python analyze.py local/brain local/main local/report
python replicate.py local/brain local/more local/extension
python sensitivity.py local/brain local/report > local/extra.json
python focus.py local/brain local/report > local/focus.json
```

Последние две команды воспроизводят дополнительные проверки основной серии. Для прогонки первых 16 наборов используйте --end 16 у sweep.py. Полный анализ требует все 128 блоков. Генератор viewer.py строит view.html по сохранённым в репозитории primary и extension. Установка зависимостей отдельно от среды приложения важна из-за разных версий NumPy. Исходные данные и промежуточные графы не включены в Git.
