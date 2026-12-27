# Происхождение данных

- E. Alpaydin и C. Kaynak. [Optical Recognition of Handwritten Digits](https://doi.org/10.24432/C50P49), UCI Machine Learning Repository, [архив](https://archive.ics.uci.edu/static/public/80/optical+recognition+of+handwritten+digits.zip). Готовые 8×8 признаков содержат число заполненных пикселей в каждой области. 30 авторов дали обучающую часть и 13 других авторов контрольную.
- Alexander Vergara. [Gas Sensor Array Drift Dataset](https://doi.org/10.24432/C5RP6W), UCI Machine Learning Repository, [архив](https://archive.ics.uci.edu/static/public/224/gas+sensor+array+drift+dataset.zip). В исходном наборе 13 910 измерений 16 датчиков с восемью признаками на датчик.
- Janelia Research Campus. [MaleCNS v1.0](https://male-cns.janelia.org/download/). Используется [ранее подготовленный двоичный граф ALPN → KC](../fly-memory/README.md) с 20 280 рёбрами.

Данные распространяются по [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). В этом опыте выбраны подмножества строк, преобразованы форматы хранения и выполнена нормировка. Сигналы не сопоставлены с конкретными рецепторами мухи. Авторы исходных данных не участвовали в оценке этой модели.

[prepare.py](prepare.py) проверяет SHA-256 исходных архивов и сортирует строки внутри каждого пула и класса по SHA-256 от фиксированного префикса, имени файла и номера строки с единицы. В data.json запись содержит исходную партию или часть, номер строки, класс с нуля и данные. В цифрах каждый символ даёт число от 0 до 16 в системе с основанием 17. Датчики упакованы как 128 чисел Float32 little endian в Base64. Метки газов перенумерованы из 1–6 в 0–5. Все строки различны, включая сравнение между обучением и проверкой. Метки и номера строк не попадают в кодировщик.
