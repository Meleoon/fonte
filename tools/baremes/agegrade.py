"""Coefficients course (5 km, 10 km) et coefficient d'âge « 1 mile » (approximation sprint / sauts).

Usage : python -I tools/baremes/agegrade.py dossier_avec_MaleRoadStd2025.xlsx_et_FemaleRoadStd2025.xlsx
Source : Alan Jones, Age-Grade-Tables (CC0), https://github.com/AlanLyttonJones/Age-Grade-Tables (dossier « 2025 Files »).
Nécessite openpyxl. Chaque tranche prend l'âge du milieu (25, 35, 45, 55).

Sortie : multiplicateur de temps = standard(sexe, âge) / standard(homme, 25 ans).
Pour « mile_age », le rapport reste dans le même sexe (l'écart homme / femme du sprint vient des records du monde).
"""
import sys
import openpyxl

AGES = {'18-29': 25, '30-39': 35, '40-49': 45, '50+': 55}


def table(path):
    ws = next(s for s in openpyxl.load_workbook(path, data_only=True) if 'Sec' in s.title)
    rows = list(ws.iter_rows(values_only=True))
    head = rows[1]
    out = {}
    for r in rows:
        if isinstance(r[0], (int, float)):
            out[int(r[0])] = {head[i]: r[i] for i in range(1, len(head)) if head[i]}
    return out


def main(d):
    m, f = table(d + '/MaleRoadStd2025.xlsx'), table(d + '/FemaleRoadStd2025.xlsx')
    for dist in ('5 km', '10 km'):
        for sex, t in (('M', m), ('F', f)):
            print(dist, sex, ' | '.join(f'{b}: {t[a][dist] / m[25][dist]:.3f}' for b, a in AGES.items()))
    for sex, t in (('M', m), ('F', f)):
        print('mile_age', sex, ' | '.join(f'{b}: {t[a]["1 Mile"] / t[25]["1 Mile"]:.3f}' for b, a in AGES.items()))


if __name__ == '__main__':
    main(sys.argv[1])
