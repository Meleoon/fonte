"""Percentiles force (rapport charge / poids de corps) tirés d'OpenPowerlifting (domaine public).

Usage : python -I tools/baremes/opl_pct.py chemin/vers/openpowerlifting-AAAA-MM-JJ.zip app/src/opl.json
Même filtre que opl.py : compétitions SBD en Raw, meilleur rapport par athlète, par sexe et tranche d'âge.
Sortie : pour chaque (sexe, tranche, mouvement), le nombre d'athlètes et les centiles 1 à 99.
"""
import csv, io, json, os, sys, zipfile
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))  # -I retire le dossier du script
from opl import LIFTS, band


def main(path, out):
    best = {}
    with zipfile.ZipFile(path) as z:
        name = next(n for n in z.namelist() if n.endswith('.csv'))
        date = name.split('/')[0].replace('openpowerlifting-', '')
        with z.open(name) as f:
            for r in csv.DictReader(io.TextIOWrapper(f, encoding='utf-8')):
                if r['Event'] != 'SBD' or r['Equipment'] != 'Raw' or r['Sex'] not in ('M', 'F'):
                    continue
                try:
                    age, bw = float(r['Age']), float(r['BodyweightKg'])
                except ValueError:
                    continue
                b = band(int(age))
                if not b or bw < 35:
                    continue
                for lift, col in LIFTS.items():
                    try:
                        kg = float(r[col])
                    except ValueError:
                        continue
                    if kg > 0:
                        k = (r['Name'], r['Sex'], b, lift)
                        best[k] = max(best.get(k, 0), kg / bw)
    groups = {}
    for (_, sex, b, lift), v in best.items():
        groups.setdefault((sex, b, lift), []).append(v)
    res = {'source': 'OpenPowerlifting', 'date': date, 'n': {}, 'p': {}}
    for (sex, b, lift), vals in sorted(groups.items()):
        vals.sort()
        res['n'].setdefault(sex, {}).setdefault(b, {})[lift] = len(vals)
        res['p'].setdefault(sex, {}).setdefault(b, {})[lift] = [round(vals[min(len(vals) - 1, len(vals) * k // 100)], 2) for k in range(1, 100)]
    with open(out, 'w', encoding='utf-8') as f:
        json.dump(res, f, separators=(',', ':'))
    print(date, {k: len(v) for k, v in groups.items()})


if __name__ == '__main__':
    main(sys.argv[1], sys.argv[2])
