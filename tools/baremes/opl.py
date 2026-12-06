"""Coefficients force par sexe et tranche d'âge, tirés d'OpenPowerlifting (domaine public).

Usage : python -I tools/baremes/opl.py chemin/vers/openpowerlifting-AAAA-MM-JJ.zip
Données : https://openpowerlifting.org (téléchargement complet, ~100 Mo zippé). Rien n'est commité.

Méthode : compétitions SBD en Raw, meilleur rapport charge / poids de corps par athlète et par
tranche, médiane par (sexe, tranche), divisée par la médiane homme 18-29. Le résultat (un nombre
par mouvement, sexe et tranche) est recopié à la main dans app/src/baremes.json.
"""
import csv, io, sys, zipfile
from statistics import median

BANDS = [(18, 29, '18-29'), (30, 39, '30-39'), (40, 49, '40-49'), (50, 120, '50+')]
LIFTS = {'bench': 'Best3BenchKg', 'squat': 'Best3SquatKg', 'deadlift': 'Best3DeadliftKg'}


def band(age):
    for lo, hi, name in BANDS:
        if lo <= age <= hi:
            return name


def main(path):
    best = {}  # (nom, sexe, tranche, mouvement) -> meilleur rapport
    with zipfile.ZipFile(path) as z:
        name = next(n for n in z.namelist() if n.endswith('.csv'))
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
                    if kg <= 0:  # barre manquée
                        continue
                    k = (r['Name'], r['Sex'], b, lift)
                    best[k] = max(best.get(k, 0), kg / bw)
    groups = {}
    for (_, sex, b, lift), v in best.items():
        groups.setdefault((sex, b, lift), []).append(v)
    for lift in LIFTS:
        ref = median(groups[('M', '18-29', lift)])
        for sex in ('M', 'F'):
            row = []
            for _, _, b in BANDS:
                g = groups[(sex, b, lift)]
                row.append(f'{b}: {median(g) / ref:.2f} (n={len(g)})')
            print(lift, sex, ' | '.join(row))


if __name__ == '__main__':
    main(sys.argv[1])
