# eSSL Biometric Terminal (ADMS / ICLOCK) Direct Cloud Push Setup

CampusHR supports direct real-time attendance pushes from **eSSL / ZKTeco** biometric terminals (e.g. `L/BM/01`) over the standard **ADMS / ICLOCK** protocol.

---

## 1. Enable on Railway (Server Side)

1. Get the device **Serial Number** from the machine keypad:
   - Press **`M/OK`** → **System Info** → **Device Info** → **Serial Num** (e.g. `BWXP231460123`).
2. In your Railway **CampusHR_JCET** production service → **Variables**, add:
   ```env
   ESSL_ALLOWED_SNS=BWXP231460123
   ```
   *(For multiple campus devices, separate serial numbers with commas: `SN1,SN2,SN3`.)*
3. Redeploy (or wait for Railway to restart). Only serial numbers listed in `ESSL_ALLOWED_SNS` are accepted; all other callers receive `403`.

---

## 2. Configure the eSSL Machine (`L/BM/01` Keypad)

1. Press **`M/OK`** → **Comm.** → **Cloud Server Setting** (or **ADMS**).
2. Set:
   - **Server Mode:** `ADMS`
   - **Enable Domain Name:** `ON`
   - **Server Address:** `campushrjcet-production.up.railway.app`
   - **Server Port:** `443`
   - **HTTPS:** `ON` *(required for Railway)*
   - **Enable Proxy Server:** `OFF`
3. Save and reboot the device.

> **Note on older firmware:** If the device menu does **not** have an `HTTPS` toggle (only plain HTTP Port `80`), Railway will redirect HTTP → HTTPS and older eSSL firmware will not follow the redirect. In that case, use a local campus LAN Bridge (TCP port `4370` → HTTPS `/api/v1/attendance/biometric/sync`).

---

## 3. Map Employee IDs (`biometric_pin`)

CampusHR automatically matches incoming eSSL `PIN` values against:
1. `employees.biometric_pin` (exact match — e.g., numeric machine ID `101`, `102`), **OR**
2. `employees.employee_code` (case-insensitive — e.g., `JCET-CSE-001`).

If staff are enrolled in `L/BM/01` with numeric IDs (`101`, `102`, ...), set each employee's `biometric_pin` once so punches link automatically.

---

## 4. Endpoints Exposed by CampusHR

| Endpoint | Purpose |
|---|---|
| `GET /iclock/cdata?SN=<SN>&options=all` | Device handshake; returns IST (`TimeZone=330`) & `Realtime=1` |
| `POST /iclock/cdata?SN=<SN>&table=ATTLOG` | Ingests tab-separated punches → feeds `syncBiometricPunches()` → replies `OK: <count>` |
| `GET /iclock/getrequest?SN=<SN>` | Heartbeat (`OK`) |
| `POST /iclock/devicecmd?SN=<SN>` | Command acknowledgement (`OK`) |
