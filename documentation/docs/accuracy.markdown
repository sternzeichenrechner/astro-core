# Accuracy

The reference is the Swiss Ephemeris 2.10.03 with its data files. 3,000 charts with random dates from 1930 to 2020 were computed twice, once here and once there.

| Point | Largest difference | Median |
|---|---|---|
| Sun | 2.0″ | 0.4″ |
| Moon | 3.3″ | 0.7″ |
| Mercury | 12.6″ | 1.6″ |
| Venus | 19.0″ | 1.0″ |
| Mars | 12.1″ | 0.9″ |
| Jupiter | 10.2″ | 3.0″ |
| Saturn | 12.9″ | 2.0″ |
| Uranus | 12.1″ | 3.4″ |
| Neptune | 18.5″ | 10.5″ |
| Pluto | 3.4″ | 1.3″ |
| True node | 21.0″ | 3.5″ |
| Ascendant | 0.8″ | below 0.1″ |
| Midheaven | 0.2″ | below 0.1″ |

An arcsecond is 1/3600 of a degree. The Ascendant row leaves out 64 charts beyond the polar circle. In 15 of them the two programs chose opposite points of the ecliptic as Ascendant, so treat angles from that far north with care.

A birth time that is wrong by one minute shifts the Ascendant by about 900 arcseconds. The rounding on a birth certificate therefore matters far more than any figure in this table.

Full text in German with the worst case for every point and the CSV file: [Validierung der Berechnungen](https://sternzeichenrechner.de/daten/validierung).

## Moon phases and eclipses

Of the 49 principal Moon phases of 2027, 46 agree to the minute with the table of the US Naval Observatory, three are one minute later. The test suite compares the first twelve of them (within two minutes) and the five eclipses with the NASA tables (within three minutes).
