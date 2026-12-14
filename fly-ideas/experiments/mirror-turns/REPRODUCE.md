# Как проверить расчёты

Все итоги уже лежат в этой папке. Тяжёлые таблицы в Git не включены. Расчёт проведён в Linux на CPU. Повторный запуск анализа с сохранёнными траекториями воспроизвёл result.json, followup.json и song.json байт в байт. Проверены пять тестов. Генерацию траекторий второй раз целиком не запускали. Windows и BAT не проверялись.

## Повороты

Для проверки на Windows при наличии файлов FlyWire в fly-ideas/workspace/data или FLY_DATA запустите RUN-TURN-CHECK.bat. Он использует Python среды проекта или системный Python, выполняет тесты, анализ готовых траекторий и дополнительные контроли. Создаёт или заменяет только local-result.json и local-followup.json. Не устанавливает пакеты и не загружает файлы. Нужен Python от 3.11 с NumPy, SciPy и PyArrow. BAT не пересчитывает физику и песню.

Исходные файлы следует сохранять как есть, включая окончания строк. Все SHA-256 проверяются в коде. Матрица и список ID взяты из [Eon fly-brain](https://github.com/eonsystemspbc/fly-brain/tree/72b04ce1436cd2a6d864bfac7d278e3a168a6d4a/data), основанного на [Shiu et al.](https://doi.org/10.1038/s41586-024-07763-9). Использованы данные, собственный расчёт отличается от их спайковой модели. Аннотации из [FlyWire](https://github.com/flyconnectome/flywire_annotations/tree/a83b2776d60d5764cef36b927f5f9679c16c47a2), см. ссылки на Berg, Schlegel, Tastekin, Matsliah, Dorkenwald и соавторов в README источника.

* [2025_Completeness_783.csv](https://raw.githubusercontent.com/eonsystemspbc/fly-brain/72b04ce1436cd2a6d864bfac7d278e3a168a6d4a/data/2025_Completeness_783.csv)
* [2025_Connectivity_783.parquet](https://raw.githubusercontent.com/eonsystemspbc/fly-brain/72b04ce1436cd2a6d864bfac7d278e3a168a6d4a/data/2025_Connectivity_783.parquet)
* [Supplemental_file1_neuron_annotations.tsv](https://raw.githubusercontent.com/flyconnectome/flywire_annotations/a83b2776d60d5764cef36b927f5f9679c16c47a2/supplemental_files/Supplemental_file1_neuron_annotations.tsv)

Воспроизведение из этой папки в отдельном окружении Python 3.12. Замените DATA путём к каталогу таблиц.

```sh
python -m pip install numpy==2.3.5 scipy==1.17.0 pyarrow==26.0.1
python test_screen.py
python screen.py DATA
python followup.py DATA > local-followup.json
```

[turns.py](turns.py) следует API [урока 4d FlyGym](https://github.com/NeLy-EPFL/flygym/blob/a63dc91a7ce432452e6521c2f3dcc1a7c2c7c6bc/tutorials/4d_turning_controller.ipynb). Для повторной генерации запускайте копию скрипта в пустом каталоге с отдельной средой Python 3.12, FlyGym 2.1.1, MuJoCo 3.16.0 и NumPy 2.5.5. Он записывает turns.csv в текущий каталог. Не обновляйте рабочую среду FlyGym 1.x ради этого расчёта. Команда `python screen.py DATA --tracks путь/turns.csv` позволяет проверить другую копию. Версии физического движка и начальные состояния могут менять траектории. Для повторного построения turns.png запустите копию plot.py с Matplotlib, screen.py, followup.json и turns.csv в одном каталоге.

## Анатомия песни

Использованы [MaleCNS Janelia v1.0](https://male-cns.janelia.org/download/), MinConf 0.5, traced-only для рёбер. В том же DATA должны лежать Supplemental_file1_neuron_annotations.tsv и эти две таблицы под короткими именами.

* [male.feather](https://storage.googleapis.com/flyem-male-cns/v1.0/connectome-data/flat-connectome/body-annotations-male-cns-v1.0-minconf-0.5.feather), 14 483 314 байт.
* [male-weights.feather](https://storage.googleapis.com/flyem-male-cns/v1.0/connectome-data/flat-connectome/connectome-weights-male-cns-v1.0-minconf-0.5-traced-only.feather), 508 025 642 байта.

Запуск в среде анализа поворотов — `python song.py DATA > local-song.json`. Отбор по полям type и synonyms, без смешивания идентификаторов MaleCNS с FlyWire. В JSON записаны суммы столбца weight для каждой группы, без оценки возбуждения и торможения.
