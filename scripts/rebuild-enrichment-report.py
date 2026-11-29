import base64
import csv
import json
from collections import Counter
from html import escape
from io import BytesIO
from pathlib import Path
from PIL import Image

root = Path('/home/js/Projects/wine')
dest = root / 'data/enrichment'
snapshot = json.loads(Path('/home/js/Projects/wine/data/enrichment/current-catalog.json').read_text())
# This October audit uses fixed indices for the original 145 records. Later
# Headstart purchases have their own source-based report and must not shift
# those indices or be reported as if they were part of the older audit.
products = [p for p in snapshot['products'] if not (p.get('importMetadata') or {}).get('id', '').startswith('takeout:headstart:')]
if len(products) != 145:
    raise ValueError('Historical audit no longer matches its 145 indexed records; review the current catalog before rebuilding.')
resolutions = json.loads((dest/'review-resolutions.json').read_text()) if (dest/'review-resolutions.json').exists() else {}
research = json.loads((root / 'data/enrichment-research.json').read_text())
sources = {i:[] for i in range(len(products))}
notes = {i:[] for i in range(len(products))}
for row in research:
    for i in row['ix']:
        sources[i] = list(dict.fromkeys(sources[i]+row.get('sources',[])))
        if row.get('note'): notes[i].append(row['note'])

not_applicable = {6,14,58,125,138,139}
reasons = {
    14:'WhatsApp and order variant identify an Israeli Verstill single-malt pair: wine finish and cognac finish, 700ml each, kosher. The original generic/generated two-bottle illustration remains; exact final strengths are only approximate in the chat (46% and 50.5%).',
    96:'Community cask pre-sale: promotional image retained; no verified photograph of the final bottle found.',
    2:'Indian domestic listings show 42.8%; export bottling strength not verified.',
    9:'Čitluk has multiple Žilavka bottlings at 12.5% and 13%; exact expression not resolved.',
    11:'Legato listings show 13.6%, but the documented older release does not verify the 2022 purchase.',
    12:'Virtuoso Cabernet Sauvignon listings differ between 13%, 13.5% and 14.5%; no verified 2022 match.',
    13:'2022 Virtuoso Shiraz identity confirmed; ABV not published in verified matching sources.',
    20:'Sol Negru Pinot Noir listings show 13.5% or 14% depending on vintage; purchased vintage not recorded.',
    21:'2023 Sol Negru Malbec lists 14%; purchased vintage not recorded.',
    22:'Sol Negru rosé listings differ between 13% and 13.5%; purchased vintage not recorded.',
    23:'Viorica lists 12.5% for 2024 and 12% for 2025; purchased vintage not recorded.',
    63:'Viorica lists 12.5% for 2024 and 12% for 2025; purchased vintage not recorded.',
    24:'Sol Negru Sauvignon Blanc listings differ between 12% and 12.5%; purchased vintage not recorded.',
    25:'Sol Negru Cabernet Sauvignon listings differ between 13% and 13.5%; purchased vintage not recorded.',
    67:'Sol Negru Cabernet Sauvignon listings differ between 13% and 13.5%; purchased vintage not recorded.',
    46:'Both dry and sweet 3 Grácia 2023 exist, with different compositions and ABVs; exact technical sheet needed.',
    112:'Sandstone Shiraz 2021 listings show 14% and 14.5%; Castelão-Shiraz is also sold under Sandstone.',
    108:'Christophe Patrice Aligoté 2024 listings show 12% and 12.5%; exact lot/vintage not recorded.',
    128:'Christophe Patrice Aligoté 2024 listings show 12% and 12.5%; exact lot/vintage not recorded.',
    115:'Matua ABV varies by vintage; purchase vintage not recorded.',
    121:'The original purchase name and promotional illustration do not identify the peach liqueur brand.',
    130:'Esk Valley Marlborough Sauvignon Blanc is 12.5% in 2023/2024 and 13% in 2025; purchase vintage not recorded.',
    132:'The stored photo says Pinot Noir but the purchase says Malbec. The importer also publishes this mismatched Pinot Noir photo; a matching Malbec photograph and precise ABV remain unverified.',
    141:'User confirmed 14% ABV. The exact Timbre Grande Reserva grape blend remains unresolved. The supplied Wine-Searcher link names Vilarissa Valley rather than Timbre, so its blend was not transferred.',
}
extra_sources = {
    2:['https://tallidrinks.in/telangana/hyderabad/spirits/morpheus-blue-premium-brandy-750ml'],
    9:['https://www.kozelj.si/vinarija-citluk/zilavka-mostar/3870083000351','https://balkan-food.com/Zilavka-Citluk-1l'],
    20:['https://www.danmurphys.com.au/product/DM_ER_2000003047_ASNPN2015','https://www.vivino.com/en/asconi-sol-negru-pinot-noir/w/7006468'],
    21:['https://wine.md/en/asconi-sol-negru-malbec-4663'],
    22:['https://mdeliverytrade.co.uk/ro/catalog/asconi','https://wineofmoldova.com/wp-content/uploads/2021/02/Catalogul-de-Aur-EN-1.pdf'],
    23:['https://note.com/tenboss123/n/n8289e8876147','https://www.meininger.de/en/wine/awarded-wines/2025-sol-negru-viorica'],
    24:['https://mdeliverytrade.co.uk/ro/catalog/asconi','https://www.elefant.ro/vin-alb-sec-asconi-sol-negru-sauvignon-0-75-l_81049079-c308-464b-b09e-55b15ac5b73f'],
    25:['https://bevmo.com/products/74388','https://kalimancaribe.com/en/asconi-sol-negru-cabernet-sauvignon-750-ml.html'],
    46:['https://borbolt.hu/kikelet-a-harom-gracia-2023-v-utolso-2db/t/24225','https://danchandgranger.com/wine/1914'],
    112:['https://www.vivino.com/en/casa-ermelinda-freitas-sandstone-shiraz-terras-do-sado/w/8910684?year=2021','https://www.time2drink.net/en/products/casa-ermelinda-freitas-sandstone-shiraz-regional-peninsula-de-setubal-2021-750ml-14-5'],
    108:['https://vinodeli.ee/en/product/patrice-aligote/','https://happywines.ro/collections/franta-1/products/christophe-patrice-aligote-2024'],
    130:['https://iwsc.net/results/detail/148373/sauvignon-blanc-2023','https://noblegreenwines.co.uk/products/esk-valley-sauvignon-blanc-marlborough'],
}
for original, other in [(23,63),(25,67),(108,128)]:
    extra_sources[other] = extra_sources[original]

project_dates = {r['id']: r['projectDate'] for r in json.loads((dest/'project-dates.json').read_text())}
def projects(p):
    return project_dates.get(p['_id'], '')

gaps=[]
for i,p in enumerate(products):
    uri=p.get('picture','')
    assert uri.startswith('data:image/'), p['name']
    Image.open(BytesIO(base64.b64decode(uri.split(',',1)[1]))).verify()
    fields=[]
    if i not in not_applicable:
        for key in ['country','alcoholPercent']:
            if not p.get(key):fields.append(key)
        if p.get('type')=='Wine':
            for key in ['grapeType','wineType']:
                if not p.get(key):fields.append(key)
    if i in {14,96,121,132}:fields.append('image identity')
    fields = [field for field in fields if field not in resolutions.get(p['_id'], {}).get('fields', [])]
    if fields:
        gaps.append(dict(id=p['_id'],index=i,name=p['name'],project=projects(p),purchaseDate=p.get('dateOfPurchase','')[:10],
            missing=fields,reason=reasons.get(i,'No sufficiently matched public specification found for the purchased wine/vintage.'),
            sources=list(dict.fromkeys(sources[i]+extra_sources.get(i,[])))))

changes=json.loads((dest/'changes.json').read_text())
stats=dict(total=len(products),images=sum(bool(p.get('picture')) for p in products),descriptions=sum(bool(p.get('description')) for p in products),
    countries=sum(bool(p.get('country')) for p in products),abv=sum(bool(p.get('alcoholPercent')) for p in products),
    missingBottleABV=sum('alcoholPercent' in g['missing'] for g in gaps),missingWineGrapes=sum('grapeType' in g['missing'] for g in gaps),
    notApplicable=len(not_applicable),imageMismatches=0,promotionalImagesForReview=0,deferredBottlePhotos=0,updatedItems=len(changes),updatedFields=sum(len(x['changes']) for x in changes))
(dest/'summary.json').write_text(json.dumps(stats,ensure_ascii=False,indent=2))
(dest/'remaining-gaps.json').write_text(json.dumps(gaps,ensure_ascii=False,indent=2))
with (dest/'remaining-gaps.csv').open('w',newline='',encoding='utf-8-sig') as f:
    w=csv.DictWriter(f,fieldnames=['id','index','name','project','purchaseDate','missing','reason','sources']);w.writeheader();w.writerows(gaps)
with (root/'data/import-images/current-data-gaps.csv').open('w',newline='',encoding='utf-8-sig') as f:
    w=csv.writer(f);w.writerow(['Item','Project','Missing image','Missing country','Missing ABV','Missing grape field','Missing wine style (wine only)','Missing description','Purchase date','Notes'])
    for i,p in enumerate(products):
        applicable=i not in not_applicable
        w.writerow([p['name'],projects(p),False,applicable and not bool(p.get('country')),applicable and not bool(p.get('alcoholPercent')),
            p.get('type')=='Wine' and not bool(p.get('grapeType')),p.get('type')=='Wine' and not bool(p.get('wineType')),not bool(p.get('description')),
            p.get('dateOfPurchase','')[:10],'Not applicable: event or mixed tasting/bottle bundle' if not applicable else reasons.get(i,'')])

html='''<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Wine catalog data review</title><style>body{font:16px system-ui;max-width:1100px;margin:35px auto;padding:0 20px;background:#faf8f4;color:#292322}article{background:white;border:1px solid #ddd;border-radius:10px;padding:18px;margin:16px 0}h2{direction:rtl;text-align:left}img{float:right;width:100px;height:180px;object-fit:contain;margin:0 0 12px 16px}article:after{content:"";display:block;clear:both}small{color:#666}a{color:#176677}li{margin:8px 0}summary{cursor:pointer}code{background:#eee;padding:2px 5px}</style><h1>Catalog enrichment and remaining review</h1><p>Audit date: 27 October 2026. Project dates now come from dated WhatsApp announcements, not project sequence numbers. All 145 items retain their locally stored image bytes. All 145 now have short factual descriptions. Country is recorded for all 139 individual drinks and the Israeli whisky pair. Event records and the mixed-origin tasting kit have no single applicable country. The user identified the peach liqueur as Peachtree; its identity, 20% strength and local photograph are now saved.</p>'''
html+=f'<p>Saved {stats["updatedFields"]} field updates across {stats["updatedItems"]} items. ABV is populated for {stats["abv"]} records; {stats["missingBottleABV"]} individual-drink records still need verified ABV. The Timbre grape blend was supplied by the user; no active grape-blend question remains. Purchase prices, dates, quantities, stock and personal review flags were preserved. Collection status was reconciled with the supplier PDF, and the Shiraz image was replaced with the original user-supplied WhatsApp photograph.</p>'
html+='<p>Some sources publish different strengths for different vintages or export lots. Nominal product specifications used where appropriate are disclosed in the change log. No average or guessed ABV was entered to conceal a gap.</p><p><a href="remaining-gaps.csv">Download remaining gaps (CSV)</a> · <a href="changes.json">Full saved change log and source URLs</a></p><h1>Items requiring review</h1>'
for g in gaps:
    p=products[g['index']]
    html+='<article><img src="'+p['picture']+'" alt="Stored product image"><h2>'+escape(p['name'])+'</h2><p><b>Project:</b> '+escape(g['project'] or 'Not recorded')+' · <b>Purchased:</b> '+g['purchaseDate']+'</p><p><b>Unverified:</b> '+escape(', '.join(g['missing']))+'</p><p>'+escape(g['reason'])+'</p><details><summary>Research sources</summary><ul>'
    for url in g['sources']:html+='<li><a href="'+escape(url,quote=True)+'">'+escape(url)+'</a></li>'
    html+='</ul></details></article>'
html+='<h1>Records with no single bottle specification</h1><ul>'
for i in sorted(not_applicable):html+='<li>'+escape(products[i]['name'])+' — '+escape(projects(products[i]))+'</li>'
html+='</ul><h1>2024 purchase records</h1><p>Eight 2024 records exist in the current catalog. This lists the imported purchase records; it does not establish that unrecorded purchases never occurred.</p>'
for p in products:
    if not p.get('dateOfPurchase','').startswith('2024-'): continue
    gap=next((g for g in gaps if g['id']==p['_id']),None)
    html+='<article><img src="'+p['picture']+'" alt="Stored product image"><h2>'+escape(p['name'])+'</h2><p>Project: '+escape(projects(p))+' · Purchased: '+p['dateOfPurchase'][:10]+'</p><p>'+escape(', '.join(gap['missing']) if gap else 'No missing applicable catalog fields.')+'</p></article>'
html+='<p>The Vellas Malbec supplier-image mismatch was resolved with the user-supplied Malbec illustration. The Verstill cognac-finish photograph was supplied by the user. The current Glen Garioch photo is accepted by the user; no active photo request remains. The illustration is not independent evidence of label specifications. The Eretz Shiraz image is now the original bottle photograph from the user’s personal WhatsApp export, replacing the generated artwork.</p></html>'
(dest/'report.html').write_text(html)
print(json.dumps(stats,ensure_ascii=False))
print('Remaining identity/image review:',[(g['name'],g['project']) for g in gaps if g['index'] in {121,132,141}])
