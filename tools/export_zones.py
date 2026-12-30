"""Writes src/zones.ts: the time zones of each country, from the IANA database of this computer.

Usage: export_zones.py [/usr/share/zoneinfo] src/zones.ts
"""
import sys
from collections import defaultdict
from pathlib import Path

source, target = Path(sys.argv[1]), Path(sys.argv[2])
country = {}
for line in (source / 'zone.tab').read_text().splitlines():
    if line and not line.startswith('#'):
        code, _, zone = line.split('\t')[:3]
        country[zone] = code

# Browsers can still report old names, such as Asia/Calcutta. Their link can point to a zone of
# another country, so the ones that changed country are written by hand.
BY_HAND = {'Africa/Asmera': 'ER', 'Africa/Timbuktu': 'ML', 'Atlantic/Jan_Mayen': 'SJ'}
version = ''
for line in (source / 'tzdata.zi').read_text().splitlines():
    if line.startswith('# version'):
        version = line.split()[2]
    if line.startswith('L '):
        _, zone, old = line.split()
        if '/' in old and not old.startswith('Etc/') and old not in country:
            code = BY_HAND.get(old) or country.get(zone)
            if code:
                country[old] = code

zones = defaultdict(list)
for zone, code in sorted(country.items()):
    zones[code].append(zone)
rows = ''.join(f"  {code}: '{' '.join(names)}',\n" for code, names in sorted(zones.items()))
target.write_text(f'// Written by tools/export_zones.py from the IANA time zone database {version}, public domain.\n'
                  f'export const ZONES: Record<string, string> = {{\n{rows}}}\n')
print(len(zones), 'countries', len(country), 'zones', version)
