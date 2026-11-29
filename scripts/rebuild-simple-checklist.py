import csv
from pathlib import Path

folder = Path('/home/js/Projects/wine/data/enrichment')
with (folder/'missing-and-questionable-checklist.csv').open(encoding='utf-8-sig') as f:
    records = list(csv.DictReader(f))

rows = []
for r in records:
    flags = [v.strip() for v in r['missing_or_review_fields'].split(';') if v.strip()]
    for flag in flags:
        status = 'MISSING'
        clue = ''
        if flag == 'alcoholPercent':
            need = 'Alcohol percentage (%) on your bottle'
            clue = r['review_notes'].split(' | ')[0]
            if 'מוריון' in r['item']:
                clue = 'Producer lists 14% for 2024. Need your bottle vintage and alcohol percentage.'
            if 'מורפיאוס' in r['item']:
                clue = 'Conflicting clues: 38% in later seller copy; 42.8% in Indian listings.'
            if 'ליקר אפרסקים' in r['item']:
                clue = 'Seller said approximately 20%; exact strength and brand unknown.'
            if clue == 'No sufficiently matched public specification found for the purchased wine/vintage.':
                clue = 'No verified value found. Read the alcohol percentage from your bottle.'
        elif flag == 'country':
            need = 'Peach liqueur brand and country'
            clue = 'Original seller did not name the brand.'
        elif flag == 'grapeType':
            need = 'Grape varieties in the blend'
            clue = 'Your link identifies Vilarissa Valley Grande Reserva, a different named wine. Need the grape varieties for Timbre Grande Reserva, ideally from its back label or technical sheet.'
        elif flag == 'project date':
            need = 'Project date or original project code'
            clue = 'Missing from the original order. Supply the project date, not the purchase/event date.'
        elif flag == 'saved ABV needs bottle/vintage confirmation':
            status = 'CHECK'
            need = 'Confirm saved alcohol percentage (%)'
            clue = 'Saved: '+r['saved_abv']+'%. '+r['review_notes'].split(' | ')[0]
        elif flag == 'selected bottle identities':
            need = 'Photo and final label strengths of the Verstill whisky pair'
            clue = 'Order #'+r['order_number']+' records the bundle but not your selections.'
        elif flag == 'tasting pack contents':
            need = 'Whisky sample names, sample sizes and alcohol percentages'
            clue = 'Exact Drink by the Dram tasting set contents were not recorded.'
        elif flag == 'generated illustration, not authenticated photograph':
            status = 'OPTIONAL'
            need = 'Real bottle photo, if you want to replace the generated image'
            clue = 'Your supplied generated Shiraz image is already stored and cropped.'
        elif flag == 'image identity':
            if 'selected bottle identities' in flags:
                continue  # Included with the bottle-selection question above.
            status = 'CHECK'
            if 'מלבק' in r['item']:
                need = 'Correct Malbec bottle photo'
                clue = 'Current supplier photo incorrectly says Pinot Noir.'
            elif 'גלן גירי' in r['item']:
                need = 'Photo of the final Glen Garioch community-cask bottling'
                clue = 'Current image is promotional; final bottle photo not verified.'
            elif 'סינגל מאלטים' in r['item']:
                need = 'Actual photo of your Verstill wine-finish and cognac-finish pair'
                clue = 'Identities resolved; current pair image is illustrative. Chat gives approximate strengths of 46% and 50.5%.'
            else:
                need = 'Peach liqueur bottle photo'
                clue = 'Current image is illustrative; brand unidentified.'
        else:
            raise ValueError(flag)
        rows.append({'Item':r['item'],'Project date':r['project_date'] or 'UNKNOWN',
                     'Status':status,'What I need from you':need,
                     'Current value or clue':clue,'Your answer':''})

output=folder/'FILL-THIS-IN-REMAINING.csv'
with output.open('w',encoding='utf-8-sig',newline='') as f:
    w=csv.DictWriter(f,fieldnames=['Item','Project date','Status','What I need from you','Current value or clue','Your answer']);w.writeheader();w.writerows(rows)
assert len({r['Item'] for r in rows}) == len(records)
assert all(r['Project date'] != 'UNKNOWN' for r in rows)
print(f'Created {output.name}: {len(rows)} questions covering all {len(records)} records; six columns, one answer per row.')
