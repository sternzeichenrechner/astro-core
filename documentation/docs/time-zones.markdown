# Clock time before 1970

## What browsers leave out

The IANA time zone database merges places whose clocks have agreed since 1970. The differences before that year move to a file called `backzone`, which browsers, Node and most operating systems do not ship. The effect, measured in Node 25 for 1 July at noon UTC:

| Place | Year | `Intl` | astro-core |
|---|---|---|---|
| Amsterdam | 1937 | UTC+1:00 | UTC+1:20 |
| Amsterdam | 1946 | UTC+2 | UTC+1 |
| Stockholm | 1942 | UTC+2 | UTC+1 |
| Stockholm | 1946 | UTC+2 | UTC+1 |
| Oslo | 1946 | UTC+2 | UTC+1 |

An hour moves the Ascendant by about 15 degrees on average, half a sign.

## Germany in 1945

On 24 May 1945 Berlin and the Soviet zone went to double summer time, UTC+3. The western zones stayed on UTC+2 and returned to UTC+1 on 16 September. The IANA zone `Europe/Berlin` describes Berlin only, so a birth in Munich that summer is off by an hour, by two hours between 16 and 24 September, and by an hour again until Berlin ended its summer time on 18 November.

The package adds a derived zone, `Europe/Berlin~West`. You do not name it yourself. `zoneForPlace` picks it from the state:

    zoneForPlace({ tz: 'Europe/Berlin', country: 'DE', admin1: '02' })  // Bavaria: "Europe/Berlin~West"
    zoneForPlace({ tz: 'Europe/Berlin', country: 'DE', admin1: '13' })  // Saxony:  "Europe/Berlin"

`admin1` follows GeoNames. From 1946 on both zones are the same.

One gap remains. Until the beginning of July 1945 American and British troops still held parts of the later Soviet zone, among them Leipzig and Thuringia. The package applies the final zone border from the start, so a birth there between 24 May and early July may be an hour off. Check such a case against a local source.

## Before standard time

Germany introduced standard time on 1 April 1893. Earlier clock times are local mean time, and that depends on the longitude of the town. Pass `lon` and the package uses it: Ulm in 1879 gets UTC+0:40, where the database alone would offer the mean time of Berlin, UTC+0:53:28.

## Times that happened twice, or never

`resolveLocalTime` returns a `status`. `ambiguous` means the clocks were set back and the time occurred twice, `nonexistent` means it was skipped. In both cases `candidates` holds the readings. Ask the person, do not guess.
