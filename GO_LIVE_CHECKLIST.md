# Go-Live Checklist: Transitioning from Mock to Live Meta Cloud API

This guide provides step-by-step instructions for transitioning the WhatsApp Business Portal from **Phase 1 (Mock Mode)** to **Phase 2 (Live Meta Cloud API Mode)**.

---

## 1. Meta Business Account & Verification
- [ ] Log in to [business.facebook.com](https://business.facebook.com).
- [ ] Verify that your business is verified in **Security Center > Business Verification**.
- [ ] Ensure legal name, physical address, and website match official documents.

## 2. Meta Developer App & WhatsApp Product
- [ ] Go to [developers.facebook.com](https://developers.facebook.com).
- [ ] Create a Business App and add the **WhatsApp** product.
- [ ] Retrieve your **Meta App ID** and **App Secret**.

## 3. Dedicated Business Phone Number
- [ ] Obtain a clean phone number dedicated to WhatsApp Business Cloud API.
- [ ] **IMPORTANT**: The number **MUST NOT** be registered on personal WhatsApp or WhatsApp Business mobile apps. If active, open WhatsApp mobile app > Settings > Account > Delete Account.
- [ ] In Meta WhatsApp Manager > Phone Numbers: Add phone number and verify ownership via SMS/Voice OTP.
- [ ] Set your 6-digit registration PIN.
- [ ] Note down the **Phone Number ID** and **WABA ID**.

## 4. Permanent System User Access Token
- [ ] In Meta Business Settings > Users > System Users:
  - Create a new System User with the **Admin** role.
  - Assign the WhatsApp app to the System User.
  - Grant permissions:
    - `whatsapp_business_messaging`
    - `whatsapp_business_management`
  - Click **Generate New Token**, select **Never Expire**, and copy the access token (`EAAG...`).

## 5. Configure Owner-Only WhatsApp Portal Settings
- [ ] Log in to this portal as **Owner** (`owner@company.com`).
- [ ] Navigate to the **WhatsApp Config** tab (`/config`).
- [ ] Enter:
  - Meta App ID
  - Meta App Secret
  - WABA ID
  - Phone Number ID
  - Permanent System User Access Token
  - Graph API Version (`v21.0`)
  - Display Phone Number
- [ ] Click **Save WhatsApp Config** (all secrets will be encrypted using AES-256-GCM).
- [ ] Click **Test Meta Connection** to verify that token permissions, quality rating, and phone ID are accepted by Meta Graph API.
- [ ] Toggle **Integration Mode** from Mock Mode to **LIVE META GRAPH API**.

## 6. Configure Webhook in Meta Developer Dashboard
- [ ] In Meta Developer Dashboard > WhatsApp > Configuration:
  - Set Callback URL to: `https://<your-domain>/api/whatsapp/webhook`
  - Set Verify Token to match the verify token displayed in the portal.
  - Click **Verify and Save**.
  - Subscribe to the `messages` webhook field.

## 7. Templates & Billing
- [ ] Add a valid payment method (credit card or credit line) in Meta Business Manager Payments.
- [ ] Sync templates in the portal or submit new templates for Meta approval.
- [ ] Note Meta policy: Marketing templates sent to US numbers (+1) will be subject to ecosystem engagement caps.

