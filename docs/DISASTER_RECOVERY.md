# Disaster Recovery & Backup Integrity Runbook

This document describes the backup, validation, and recovery procedures for the Premium Pharmacy Web Platform.

## 1. Backup Strategies
- **Primary Database:** MongoDB Atlas Automated Backups (daily snapshots, 7-day retention).
- **Secondary Backups:** S3/Cloud storage dump export triggers.
- **RPO (Recovery Point Objective):** 24 hours (maximum age of backup data before loss).
- **RTO (Recovery Time Objective):** 4 hours (target timeline to restore full operational services).

---

## 2. Integrity Verification (Recovery Drill)

The platform includes an automated recovery integrity verification suite that performs checks on restored database instances.

### Run a Local Recovery Verification Drill
Execute the following command in the API project workspace to execute a simulated restore verification check:
```bash
npm run db:drill
```

The script will output verification tables auditing document counts, collection indexes, and checksum structures to prove absolute restore integrity.

---

## 3. Step-by-Step Restoration Protocol

In the event of database failure or corrupted states:
1. **Provision Target DB Instance:** Set up a clean, isolated database cluster.
2. **Retrieve Latest Safe Backup:** Download the most recent daily backup snapshot.
3. **Execute Restore:**
   ```bash
   mongorestore --uri="<TARGET_MONGODB_URI>" --drop --archive=<BACKUP_FILE_PATH>
   ```
4. **Validate Integrity:** Update the `MONGODB_URI` environment variable to point to the restored DB and execute the verification drill:
   ```bash
   npm run db:drill
   ```
5. **Re-activate Client Services:** Swap production environment variables to target the newly validated database instance.

---

## 4. Key-Loss & Outage Simulation Checks

- **Provider Outage:** If MongoDB Atlas or Railway experiences downtime, traffic must be routed to secondary DNS clusters or cached read-only storefront structures.
- **CMS/Upload Outages:** In-app fallbacks bypass Cloudinary lookups using localized minified fallback assets.
