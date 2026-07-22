# Go live on GoDaddy — bikelifekings.com

You have **both** the domain and hosting, but DNS is still on GoDaddy’s
**parking** page (`/lander`). Until DNS points at hosting **and** files are in
`public_html`, the site will look empty.

Upload zip on your Mac:

`/Users/moeali/BIKELIFE/bikelifekings-website.zip`

---

## Step 1 — Connect the domain to hosting (not parking)

1. GoDaddy → **My Products**
2. Find **Web Hosting** for this site → **Manage**
3. Look for **Set up** / **Change domain** / **Add domain** / **Connect domain**
4. Choose **bikelifekings.com** (and www)
5. If asked about DNS, choose **Connect my domain** / use hosting nameservers

### Turn off parking / forwarding

1. My Products → **Domains** → **bikelifekings.com** → **DNS** (or **Domain Settings**)
2. If **Forwarding** is on → **Remove** / turn it off
3. If you see “Parked” / “Coming soon” lander options → disable them

### Point DNS at hosting

**Option A (easiest):** In Domains → DNS, set nameservers to the ones shown in
your **Hosting** dashboard (often like `nsXX.domaincontrol.com`).

**Option B:** Keep GoDaddy nameservers, but set records from Hosting → **DNS** / **Server IP**:

| Type | Name | Value |
| --- | --- | --- |
| A | `@` | *(your hosting IP from hosting dashboard)* |
| CNAME | `www` | `bikelifekings.com` **or** the CNAME GoDaddy shows |

Right now `@` / `www` resolve to parking IPs `15.197.148.33` / `3.33.130.190`.
Those must be replaced with your **hosting** IP (or hosting nameservers).

DNS can take a few minutes to a few hours.

---

## Step 2 — Upload the website

1. Hosting → **Manage** → **File Manager** (cPanel) → open **`public_html`**
2. Delete GoDaddy’s default `index.html` / coming-soon files if present
   (keep `cgi-bin` if it’s there)
3. **Upload** `bikelifekings-website.zip`
4. Right-click the zip → **Extract**
5. Confirm you see directly in `public_html`:
   - `index.html`
   - `css/`
   - `js/`
   - `assets/`
   - `api/`
   - `play/`
   - `privacy/`
   - `.htaccess`

**Wrong:** `public_html/website/index.html`  
**Right:** `public_html/index.html`

6. For high scores: select `api/scores.json` → Permissions → **644**
   (if submit fails later, try **666**)

---

## Step 3 — Test

1. Open https://www.bikelifekings.com  
   You should see **BIKELIFE** (not a blank lander).
2. https://www.bikelifekings.com/api/scores.json → JSON board
3. https://www.bikelifekings.com/privacy/ → privacy page
4. https://www.bikelifekings.com/play/ → web demo

### App Store Connect

Privacy Policy URL:

`https://www.bikelifekings.com/privacy/`

---

## If it’s still blank

- Incognito window (cache)
- Confirm File Manager shows `public_html/index.html` (not nested in a subfolder)
- Hosting dashboard → note the **IP** and compare to what `nslookup bikelifekings.com` returns — if you still see `15.197…` / `3.33…`, DNS is still parking
- SSL: Hosting → enable free SSL / wait for HTTPS once DNS is correct
