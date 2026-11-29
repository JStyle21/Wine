import csv
import json
import re
from html import escape
from pathlib import Path

root = Path('/home/js/Projects/wine/data')
snapshot = json.loads(Path('/home/js/Projects/wine/data/enrichment/current-catalog.json').read_text())
# The research and resolutions below refer to indices in the original audit.
# Newer Headstart purchases are documented in data/headstart-import/summary.md.
products = [p for p in snapshot['products'] if not (p.get('importMetadata') or {}).get('id', '').startswith('takeout:headstart:')]
if len(products) != 145:
    raise ValueError('Historical checklist no longer matches its 145 indexed records; review the current catalog before rebuilding.')
gaps = {r['id']: r for r in json.loads((root/'enrichment/remaining-gaps.json').read_text())}
projects = {r['id']: r for r in json.loads((root/'enrichment/project-dates.json').read_text())}
research = json.loads((root/'enrichment-research.json').read_text())
not_physical = {6, 58, 138, 139}
resolutions = json.loads((root/'enrichment/review-resolutions.json').read_text()) if (root/'enrichment/review-resolutions.json').exists() else {}
abv_review = {0, 27, 29, 30, 36, 44, 66, 69, 84, 85, 86, 90, 123}
sources = {i: [] for i in range(len(products))}
abv_notes = {i: [] for i in abv_review}
for r in research:
    for i in r['ix']:
        sources[i] += r.get('sources', [])
        if i in abv_review and 'alcoholPercent' in r and r.get('note'):
            abv_notes[i].append(r['note'])

image_sources = {}
for path in ['jstyle/manifest.json', 'web-search/manifest.json', 'bottle-cleanup/manifest.json', 'remaining-cleanup/manifest.json']:
    for r in json.loads((root/'import-images'/path).read_text()):
        pid = r.get('productId', r.get('id'))
        image_sources.setdefault(pid, []).append(r.get('page', r.get('imageSource', '')))
rose = json.loads((root/'import-images/asconi-rose/manifest.json').read_text())
image_sources.setdefault(rose['id'], []).append(rose['source'])

rows=[]
for i,p in enumerate(products):
    project = projects.get(p['_id'], {})
    gap = gaps.get(p['_id'], {})
    issues = list(gap.get('missing', []))
    notes = [gap['reason']] if gap else []
    if not project.get('projectDate'):
        issues.append('project date')
        notes.append('Original purchase confirmation has no dated project code. Purchase/event dates do not establish the project date.')
    if i in abv_review and 'alcoholPercent' not in resolutions.get(p['_id'], {}).get('fields', []):
        issues.append('saved ABV needs bottle/vintage confirmation')
        notes += abv_notes[i]
    if i == 125 and 'tasting pack contents' not in resolutions.get(p['_id'], {}).get('fields', []):
        issues.append('tasting pack contents')
        notes.append('Need the names, sample volumes and ABVs of the whiskies in this exact tasting set; a single pack ABV/country is not applicable.')
    if i == 121 and not p.get('country'):
        notes.append('Research clue only: original seller page calls it a familiar peach liqueur, deliberately hides the brand and gives approximately 20% ABV. This is not a verified exact strength or identity.')
        sources[i].append('https://bakbookim.com/collections/apr3')
    if i == 93 and not resolutions.get(p['_id']):
        notes.append('Research clue: producer 2024 Morillon Blanc technical sheet gives 14% and 100% Chardonnay. Purchased vintage is not recorded; confirm the actual bottle vintage/ABV.')
    if i == 120:
        notes.append('Historical source wrongly categorized this Ginato pair as white wine. Current catalog correctly records Gin / Italy / 43%; historical source note is retained, not an unresolved category change.')
    if i == 144:
        notes.append('Historical source wrongly categorized Pouilly-Fume as brandy/cognac. Current catalog records Wine / White / Sauvignon Blanc; historical conflict is retained.')
    if i == 139:
        notes.append('Accounting distinction, not a missing price: catalog line total is ILS175; ILS2 was paid using 200 stars, leaving ILS173 cash/card paid.')
    if image_sources.get(p['_id']):
        notes.append('Replacement/cropped photo provenance is available. Exact photographed vintage, export label and packaging are not guaranteed unless the source explicitly matches them.')
    if resolutions.get(p['_id']):
        notes += resolutions[p['_id']].get('evidence', [])
    physical = i not in not_physical
    quantity = p.get('quantityBought')
    order = next((t.removeprefix('הזמנה ') for t in p.get('importMetadata',{}).get('tags',[]) if t.startswith('הזמנה ')), '')
    rows.append({
        'item_id': p['_id'], 'item': p['name'],
        'project_date': project.get('projectDate',''),
        'original_project_code': '; '.join(project.get('original',[])),
        'project_date_basis': 'Dated project announcement in WhatsApp export; see saved project evidence' if project.get('projectDate') else 'Missing',
        'order_number': order, 'purchase_date_reference_only': p.get('dateOfPurchase','')[:10],
        'missing_or_review_fields': '; '.join(dict.fromkeys(issues)),
        'review_notes': ' | '.join(notes),
        'saved_country': p.get('country',''), 'saved_abv': p.get('alcoholPercent',''),
        'saved_grapes': '; '.join(p.get('grapeType',[])), 'saved_wine_style': p.get('wineType',''),
        'purchased_units_or_packs': quantity, 'line_total_ils': p.get('price',''),
        'calculated_price_per_unit_or_pack_ils': round(p['price']/quantity,2) if quantity and p.get('price') is not None else '',
        'remaining_stock_status': 'Unknown: please supply actual remaining units/packs' if physical and p.get('stock') is None else 'Not applicable: event/workshop' if not physical else p.get('stock'),
        'collection_status': 'Confirmed collected: supplier PDF/account evidence or existing confirmation' if p.get('pickupStatus') else 'Not collected: supplied PDF status confirmed correct by user on 27.10.2026' if physical else 'Not applicable: event/workshop',
        'pickup_window': ('; '.join(filter(None, [p.get('pickupRange',''), ('Estimated 2–3 months: '+p['pickupEstimate']['start']+' to '+p['pickupEstimate']['end']) if p.get('pickupEstimate') else '']))) if physical else 'Not applicable',
        'research_sources': '\n'.join(dict.fromkeys(sources[i] + gap.get('sources',[]))),
        'photo_sources': '\n'.join(dict.fromkeys(image_sources.get(p['_id'],[]))),
        'your_verified_project_date': '', 'your_verified_abv': '', 'your_verified_country': '',
        'your_verified_grapes_or_pack_contents': '', 'your_actual_stock': '',
        'your_collection_confirmation': '', 'your_image_filename': '', 'your_notes': '',
    })

dest = root/'enrichment'
for filename, selected in [('all-records-review-worksheet.csv', rows), ('missing-and-questionable-checklist.csv', [r for r in rows if r['missing_or_review_fields']])]:
    with (dest/filename).open('w', encoding='utf-8-sig', newline='') as f:
        w=csv.DictWriter(f, fieldnames=list(rows[0])); w.writeheader(); w.writerows(selected)

html='''<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Complete catalog review checklist</title><style>body{font:16px system-ui;max-width:1150px;margin:24px auto;padding:0 18px;color:#262626;background:#f7f7f7}article{background:white;padding:18px;margin:14px 0;border:1px solid #ddd;border-radius:8px}article:after{content:'';display:block;clear:both}img{width:100px;height:170px;object-fit:contain;float:right;margin:0 0 12px 16px}h2{font-size:18px}li{margin:8px 0}a{color:#075f75}summary{cursor:pointer}input{width:95%;padding:9px}small{color:#555}</style><h1>Complete missing and questionable data checklist</h1><p>Prepared 27 October 2026. All 145 project dates are supported by dated WhatsApp announcements. Project codes are sequence identifiers, not calendar days. Purchase dates are included separately to locate the order.</p><p>All 145 images and descriptions exist locally. All 64 alcohol-percentage questions were answered by the user and applied. Peachtree was identified and both supplied image replacements were saved. All worksheet questions have been processed, including the user-confirmed Timbre grape blend and the photographed tasting-kit contents. The Verstill cognac-finish front and back photos are stored locally. Verstill cognac finish is confirmed at 50.5% and wine finish at 49.2%. The user accepts all current photos and will update remaining stock later. All 145 project dates are resolved. The Shiraz illustration has been replaced with an original bottle photograph from the personal WhatsApp export.</p><p>Remaining stock is unknown for all 141 physical-product records. All physical collection statuses have been confirmed by the user: 11 product records in seven orders remain uncollected according to the supplied PDFs; all other physical purchases were collected. Event/workshop records are excluded from those counts. Purchase quantities count units or packs, not necessarily individual bottles.</p><p><a href="missing-and-questionable-checklist.csv">Focused editable checklist</a> · <a href="all-records-review-worksheet.csv">All 145 records: editable worksheet</a></p><input id="search" type="search" aria-label="Filter checklist" placeholder="Filter by name, project, order, or issue"><div id="records">'''
for p,r in zip(products,rows):
    html+='<article><img alt="Current locally stored image" src="'+p['picture']+'"><h2>'+escape(r['item'])+'</h2><p><b>Project:</b> '+escape(r['project_date'] or 'Unknown')+' <small>('+escape(r['original_project_code'])+')</small> · <b>Order:</b> '+r['order_number']+' · <b>Purchased (reference only):</b> '+r['purchase_date_reference_only']+'</p>'
    html+='<p><b>Missing / questionable:</b> '+escape(r['missing_or_review_fields'] or 'No specific metadata gap flagged; see general stock/provenance checks.')+'</p>'
    html+='<p><b>Saved:</b> ABV '+escape(str(r['saved_abv']))+'; country '+escape(r['saved_country'])+'; grapes '+escape(r['saved_grapes'])+'; style '+escape(r['saved_wine_style'])+'</p>'
    html+='<p>'+escape(r['review_notes'])+'</p><details><summary>Stock, collection, price and research sources</summary><ul>'
    for k in ['remaining_stock_status','collection_status','purchased_units_or_packs','line_total_ils','calculated_price_per_unit_or_pack_ils']:
        html+='<li>'+escape(k)+': '+escape(str(r[k]))+'</li>'
    for url in (r['research_sources']+'\n'+r['photo_sources']).splitlines():
        if url.startswith('https://'):html+='<li><a href="'+escape(url,quote=True)+'">'+escape(url)+'</a></li>'
    html+='</ul></details></article>'
html+='''</div><script>document.querySelector('#search').addEventListener('input',e=>{const q=e.target.value.toLowerCase();document.querySelectorAll('article').forEach(a=>a.hidden=!a.textContent.toLowerCase().includes(q))})</script></html>'''
(dest/'complete-review-checklist.html').write_text(html)
print(json.dumps({'allRecords':len(rows),'focusedReviewRecords':sum(bool(r['missing_or_review_fields']) for r in rows),'physicalStockUnknown':sum(r['remaining_stock_status'].startswith('Unknown') if isinstance(r['remaining_stock_status'],str) else False for r in rows),'physicalCollectionUnconfirmed':sum(r['collection_status'].startswith('No confirmation') for r in rows),'files':['complete-review-checklist.html','missing-and-questionable-checklist.csv','all-records-review-worksheet.csv']}))
