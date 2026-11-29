# Wine & Spirit Collection Tracker

A Hebrew, right-to-left collection tracker for wines, spirits and events. The React app, Express API and MongoDB run in Docker. Product photos are stored in the database, so the collection does not depend on external image URLs.

For the latest implementation and deployment status, see [PROGRESS.md](PROGRESS.md).

## Using the app

- **מועדף / לקנות שוב**: a product you would buy again.
- **מעניין / לקנייה הבאה**: a product you want to buy next time.
- **נטעם**: you tasted or reviewed it.
- **נרכש**: you purchased it. This flag controls purchase statistics and pending orders; a purchased item can also be marked as a favorite.
- **נאסף**: the purchase was actually received. An estimated pickup date does not mark it as received.

The pending-orders view groups outstanding items by order. Its date overview highlights the nearest future pickup estimate, flags passed estimates and current estimate ranges, and keeps undated orders visible. Select an overview entry to jump to its order. Manually entered dates take priority; event dates are excluded from pickup estimates. Estimates do not confirm that an order is ready. Once an automatic range has passed, a saved shipping status replaces it with the current status and no updated date; the app does not label that old calculation as an overdue pickup. Manually entered dates and supplier estimates remain visible. Its status is the last saved status, not a live connection to the seller. A manually entered estimated pickup date takes priority over a supplier's range or the automatic 2–3 month estimate based on the purchase date. Different dates in one order are shown per item. Existing imported project dates remain in the stored history.

The Add/Edit item dialog groups item details, purchase details, photos and personal markings. It has persistent field labels, consistent input heights, right-side checkboxes and visible Save/Cancel actions while the fields scroll. Only the name is required. A grape name left in the input is included when saving and triggers the unsaved-changes confirmation when closing.

When adding an item, stock starts at the entered quantity. A purchased item with no quantity specified starts at one; an item with no quantity and no purchase is left unknown. Stock can be adjusted independently when editing.

The catalog starts with **המוצרים שרכשתי** selected and empty filters. This shows purchased products, including those no longer in stock. Use **כל המוצרים** for the complete catalog, including unpurchased historical offers, or **במלאי** for recorded stock greater than zero. The In stock button shows its product count as soon as purchases load, including stock on unpurchased products. Search and filters work within the selected view; pending orders remain independent.

Catalog buttons and filter controls use equal sizes within each group, centered labels and responsive rows. Summary values and labels keep consistent vertical alignment. Displayed money, including totals and per-unit averages, rounds up to whole shekels; stored prices and editable amounts remain exact. Alcohol percentages retain their precision.

The four summary cards show purchased units, total item spend, favorite products and products marked Tasted. These are account totals, independent of catalog filters. Favorite and tasting changes refresh the totals automatically. Tasted counts marked products; it does not estimate consumed units from unknown stock.

The four catalog buttons are All products, Purchased, In stock and Pending orders. Filters are search, type, country and personal markings. Use the personal-markings menu to combine favorites/buy again and buy next time. Tasted and purchased remain stored and editable on each item. Personal markings, types and countries each match any selection within their group. Search remains required, with existing typo-tolerant matching. Filter-menu checkboxes appear on the right. All markings clears the personal choices. Results appear with the most recently added first.

Use **השוואת פרויקט** beside **הוסף חדש** in the header to paste a public `https://www.bakbookim.co.il/projects/...` link. The comparison uses your complete catalog, including unpurchased historical offers, and shows favorite/buy-again, interested/buy-next-time, existing, new-to-your-catalog and possible matches. All project products appear by default. The count buttons are clickable filters: All, Buy again, Buy next time, New, Review and Existing. Select multiple categories to match any selected category; All clears them. There is no hidden-products checkbox or original-project link. Select **פרטי מוצר** for the source description, or select **פתיחת הפריט באוסף** for full details and existing markings. Mobile uses a full-screen dialog and compact photo cards. Desktop shows two columns. Possible matches stay collapsed until **בדיקת התאמות** is selected.

Names ignore punctuation, pack prefixes and word order. Matching rejects conflicting drink types, wine colors/styles and distinct identified grape varieties. Unreviewed names with unknown drink types or wine colors cannot become confirmed name-only matches. Reviewed aliases confirm the wine identity, while each vintage keeps its own personal history. A specified project vintage scopes inventory to that vintage; other and unknown-vintage history is labeled separately. Ambiguous names and unreviewed spelling differences stay flagged for review. Each card shows recorded stock summed across its eligible wine records before result truncation. Pending, unreceived orders are excluded. Missing stock is labeled stock not updated; positive totals are labeled recorded stock. Unpurchased historical offers with no stock do not make inventory unknown. Possible matches never contribute to the offer's stock count. A missing project vintage is explicitly marked unknown. “New” means no match was found in your catalog, not a claim that the bottle has never been offered. The comparison fetches only the public project from the allowed Bakbookim host; it sends no catalog data to the seller. It does not create products or change purchases, favorites, inventory or existing product photos. Explicit edits in the item details still save normally. Project photos are fetched by the server from approved HTTPS image hosts, validated, and retained as original bytes in the owner-scoped `projectOfferImages` database collection. The browser loads authenticated local thumbnails on demand and never links directly to the external image host. Missing or failed photos show a placeholder. Existing item details still use the original product photos. Include all `wineApp.*` collections in backups to preserve these project photos too.

Confirmed duplicates use one canonical product. Alternate names remain searchable and participate in project comparisons; old item links open the surviving record with its personal markings. Reviewed merges preserve the personal purchase, inventory and photo, and archive original records/photos in `productMergeArchive`. Different known vintages, uncertain identities and separate purchase transactions require separate review. Back up all `wineApp.*` collections to retain the recovery archive.

The catalog and project comparison share owner-scoped identities in `wineIdentities`. Product records link through `wineIdentityId`; reviewed Hebrew/English names and spelling aliases belong to the identity. The catalog presents one card per verified wine. Details load its complete vintage and purchase history, including records outside the current Purchased filter. Each record keeps its own Favorite, Interested, Tasted, Purchased, price, quantity and stock. Summary marking/edit/delete actions open details so you can select the intended record. Historical offer prices never count as purchase spending.

Comparison cards show each saved historical marking once. The note above the results explains that the full vintage/purchase breakdown is inside item details; those records retain separate markings. Positive inventory shows recorded stock, missing stock on purchases says stock not updated, explicit zero says out of stock, and catalog-only wines say not purchased. New or uncertain matches omit inventory totals. Pending receipts do not contribute stock. Similar names, conflicting identities and ambiguous aliases require review. The initial Nov1226 review is recorded in `data/identity-reviews/nov1226.json`; runtime matching uses database identities rather than frontend product-ID exceptions. Identity initialization and guarded rollback scripts are in `backend/src/scripts`. Their private recovery report stores the original metadata; initialization adds identity links without rewriting purchases, markings or photos. Include `wineIdentities` in the existing full `wineApp.*` backup workflow.

Country filters list countries recorded in the database and follow the selected type. Non-alcohol goods stay in unfiltered All products and under Other, while alcohol-country and wine filters exclude them. In an Other product's form, use **פריט ללא אלכוהול** to mark food, equipment or alcohol-free products. Other also supports alcoholic drinks without a dedicated type.

Sign-in has no automatic expiry. Refreshing upgrades a valid existing session. Logout clears the browser's session; changing the password revokes all existing sessions.

The catalog initially fetches compact information for purchases only. Opening All products or In stock fetches the full catalog once for the session. It filters and sorts the loaded records locally and renders only the cards near the current page position. Historical offers do not imply a purchase: their original sale prices and project references remain source evidence rather than paid prices, stock or purchase dates. Images are fetched on demand using the signed-in account; product details use the original image. Refresh the page to see changes made from another device.

## Run locally

Install Docker Engine with the Compose plugin, then run:

```sh
docker compose up -d --build
```

Open <http://localhost:3002>. Data is stored in the `mongodb_data` Docker volume. The local setup uses a development JWT secret and publishes the API and MongoDB ports; use the Oracle configuration below for a server.

Historical reference photos use the `productImages` collection in the same database; product records keep the image reference. Existing inline photos remain supported. Back up every `wineApp.*` collection to include both formats.

The `image_cache` volume holds generated thumbnails, capped at approximately 256 MB. It is disposable: thumbnails are recreated as needed. Original images remain in MongoDB and are included in database backups.

On a **new, empty** database, set `ADMIN_PASSWORD` in a local `.env` before starting to create the initial `admin` user. Use a password of at least 10 characters. An existing database and its users are preserved; changing `ADMIN_PASSWORD` alone does not change an existing user's password.

## Deploy to an Oracle Cloud server

The production Compose file keeps MongoDB and the API off host ports, disables public registration, and binds the app to loopback. A Caddy proxy can expose the app over HTTPS using either a public IP address or a domain. An SSH tunnel is also supported. Install Docker Engine, the Compose plugin and OpenSSL on the server. Copy this project to the server; do not copy `node_modules`, `.env`, or the local Docker volume.

If you have a prepared `wine-oracle-deployment-*.tar.gz` bundle, transfer it securely, extract it, and enter the `wine-deployment` directory. It includes a `wine-backup.archive.gz` snapshot. Make a new backup before migration if the local collection has changed since the bundle was created.

1. In the project directory on the server, create your settings:

   ```sh
   cp .env.example .env
   chmod 600 .env
   openssl rand -hex 32
   openssl rand -hex 20
   ```

   Put the first generated value in `JWT_SECRET` and the second in `ADMIN_PASSWORD` in `.env`. Keep these values private. `ADMIN_USERNAME` defaults to `admin`; `WINE_PORT` defaults to `3002`. The admin password is used to create the initial account only if that username does not exist.

2. To move an existing collection, first make a backup on the **current machine** while its app is running:

   ```sh
   docker compose exec -T mongodb mongodump --db=wineApp --archive --gzip > wine-backup.archive.gz
   chmod 600 wine-backup.archive.gz
   ```

   This includes products, locally stored photos and users. Transfer the archive securely to the project directory on the server, for example with `scp`. Avoid editing the collection during the dump so the backup represents a consistent point in time.

3. On the **server**, restore into a new, empty production database before starting the application:

   ```sh
   docker compose -f docker-compose.oracle.yml up -d mongodb
   docker compose -f docker-compose.oracle.yml ps
   docker compose -f docker-compose.oracle.yml exec -T mongodb mongorestore --archive --gzip --nsInclude='wineApp.*' < wine-backup.archive.gz
   docker compose -f docker-compose.oracle.yml up -d --build
   ```

   Wait until MongoDB is healthy before restoring. Skip the restore commands for a new collection and simply run the final `up` command. Restore only into an empty database; the command does not replace existing data. The production database is separate from the local Compose database.

4. After restoring, set `ADMIN_USERNAME` in `.env` to the username in the restored database. Reset its password to the new `ADMIN_PASSWORD` before exposing the app:

   ```sh
   docker compose -f docker-compose.oracle.yml up -d --no-deps backend
   docker compose -f docker-compose.oracle.yml exec -T backend node dist/scripts/resetAdminPassword.js
   ```

   Restoring also restores the old password hash; setting `ADMIN_PASSWORD` in `.env` does not itself reset it. For an empty database the initial account already uses the configured password, so the reset is unnecessary.

5. Choose public HTTPS by IP or domain, or use the optional private SSH tunnel below.

### Public HTTPS using the server IP

Set `WINE_PUBLIC_IP` in `.env` to the server's public IPv4 address. Allow inbound TCP port 443 in the Oracle network security group or security list and the host firewall, and ensure that port is free. Then start the IP HTTPS profile:

```sh
docker compose -f docker-compose.oracle.yml --profile ip-https up -d
```

Open `https://YOUR_PUBLIC_IP/wine/`. The root URL redirects to `/wine/`; the public API is `/wine/api`. This profile uses the TLS-ALPN challenge on port 443, so it does not occupy port 80. Let's Encrypt issues a short-lived IP certificate; Caddy renews it automatically and stores its certificate data in Docker volumes. Keep port 443 reachable for renewals and update `WINE_PUBLIC_IP` if the public address changes. Use the IP profile or the domain profile, not both, because both use port 443.

### Optional: public HTTPS using a domain

Point a domain at the server, set `WINE_DOMAIN` in `.env`, and permit inbound TCP ports 80 and 443 in the instance's Oracle network security group or security list **and** its host firewall. Then start the HTTPS profile:

```sh
docker compose -f docker-compose.oracle.yml --profile https up -d
```

Open `https://YOUR_DOMAIN/wine/`. Caddy obtains and renews certificates for the configured domain; its certificate data is persisted in Docker volumes. The app remains bound to loopback and Caddy proxies it. See [Caddy automatic HTTPS](https://caddyserver.com/docs/automatic-https) and [Oracle security lists](https://docs.oracle.com/en-us/iaas/Content/Network/Concepts/securitylists.htm) for networking details.

### Optional: private SSH tunnel

```sh
ssh -L 33002:127.0.0.1:3002 your-user@your-server
```

Open <http://localhost:33002/wine/> on your computer. If you changed `WINE_PORT`, use that port on the right-hand side of the tunnel.

### Build images on a more powerful computer

If the server does not have enough memory to build the application, build the images on another computer with the same CPU architecture and transfer them to the server:

```sh
# On the build computer, from the project directory
docker build -t wine-production-backend:latest ./backend
docker build --build-arg REACT_APP_API_URL=/wine/api --build-arg PUBLIC_URL=/wine -t wine-production-frontend:latest ./frontend
docker save wine-production-backend:latest wine-production-frontend:latest | gzip > wine-images.tar.gz
scp wine-images.tar.gz your-user@your-server:~/wine/

# On the server, from the deployment directory
docker load -i wine-images.tar.gz
docker compose -f docker-compose.oracle.yml --profile ip-https up -d --no-build
```

The image names match the Compose project name. Use the appropriate profile for your setup, or omit `--profile ip-https` when using only an SSH tunnel.

### Maintenance

```sh
# Rebuild after updating the project
docker compose -f docker-compose.oracle.yml up -d --build

# Back up the production database
docker compose -f docker-compose.oracle.yml exec -T mongodb mongodump --db=wineApp --archive --gzip > wine-backup.archive.gz
chmod 600 wine-backup.archive.gz

# Stop containers while keeping their data volumes
docker compose -f docker-compose.oracle.yml --profile https --profile ip-https down
```

Keep backups in a private location outside the server as well. Do not use `down -v` unless you intend to delete the database and certificate volumes. [MongoDB's restore documentation](https://www.mongodb.com/docs/database-tools/mongorestore/) describes archive restores and namespace selection.

## Development and verification

The frontend's development server proxies `/api` to `localhost:5001`. For a non-Docker backend, set `MONGO_URI` and `JWT_SECRET`, then run `npm run dev` in `backend`; run `npm start` in `frontend`.

```sh
cd frontend
CI=true npm test -- --watchAll=false --runInBand
```

The API accepts `search`, `type`, `country`, `wineType`, `fav`, `purchased`, `reviewed`, `interested`, `sortBy`, and `order` filters on `GET /api/products`. `compact=true` excludes image data from catalog and mutation responses; authenticated `GET /api/products/:id/image` serves a cached thumbnail or the original with `size=full`. Product routes require authentication and are scoped to the signed-in user.
