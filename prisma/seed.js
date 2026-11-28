const { PrismaClient } = require("@prisma/client");
const bcrypt = require("bcryptjs");
const crypto = require("crypto");

const prisma = new PrismaClient();

const ALGORITHM = "aes-256-gcm";
const IV_LENGTH = 12;

function encryptSecret(plainText) {
  if (!plainText) return "";
  const envKey = process.env.ENCRYPTION_KEY || "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef";
  let key;
  if (envKey.length === 64) {
    key = Buffer.from(envKey, "hex");
  } else {
    key = crypto.createHash("sha256").update(envKey).digest();
  }
  const iv = crypto.randomBytes(IV_LENGTH);
  const cipher = crypto.createCipheriv(ALGORITHM, key, iv);
  let encrypted = cipher.update(plainText, "utf8", "hex");
  encrypted += cipher.final("hex");
  const tag = cipher.getAuthTag();
  return `${iv.toString("hex")}:${tag.toString("hex")}:${encrypted}`;
}

async function main() {
  console.log("Seeding WhatsApp Business Portal database...");

  // 1. Create Organization
  const org = await prisma.organization.upsert({
    where: { slug: "acme-corp" },
    update: {},
    create: {
      name: "Acme Global Enterprise",
      slug: "acme-corp",
      phoneQualityRating: "GREEN",
      messagingLimitTier: "TIER_10K",
      walletBalance: 248.50,
      currency: "USD",
    },
  });

  console.log("Created Organization:", org.name);

  // 2. Create Users
  const passwordHash = await bcrypt.hash("password123", 10);

  const owner = await prisma.user.upsert({
    where: { email: "owner@company.com" },
    update: {},
    create: {
      email: "owner@company.com",
      passwordHash,
      name: "Alex Vance (Owner)",
      role: "OWNER",
      organizationId: org.id,
    },
  });

  const admin = await prisma.user.upsert({
    where: { email: "admin@company.com" },
    update: {},
    create: {
      email: "admin@company.com",
      passwordHash,
      name: "Sarah Connor (Admin)",
      role: "ADMIN",
      organizationId: org.id,
    },
  });

  const agent = await prisma.user.upsert({
    where: { email: "agent@company.com" },
    update: {},
    create: {
      email: "agent@company.com",
      passwordHash,
      name: "James Bond (Agent)",
      role: "AGENT",
      organizationId: org.id,
    },
  });

  console.log("Created Users: Owner, Admin, Agent");

  // 3. WhatsApp Config (Owner Only)
  await prisma.whatsAppConfig.upsert({
    where: { organizationId: org.id },
    update: {},
    create: {
      organizationId: org.id,
      metaAppId: "987654321098765",
      appSecretEncrypted: encryptSecret("mock_meta_app_secret_1234567890abcdef"),
      wabaId: "100200300400500",
      phoneNumberId: "109876543210987",
      accessTokenEncrypted: encryptSecret("EAAGmock_meta_system_user_access_token_production_quality_test"),
      webhookVerifyTokenEncrypted: encryptSecret("wa_portal_meta_webhook_secret_verify_token_2026"),
      apiVersion: "v21.0",
      displayPhoneNumber: "+1 (555) 234-5678",
      isLiveMode: false, // Start in Mock Mode as required for Phase 1
    },
  });

  // 4. Templates
  const templatesData = [
    {
      name: "order_confirmation_v1",
      category: "UTILITY",
      language: "en_US",
      status: "APPROVED",
      componentsJson: JSON.stringify([
        { type: "HEADER", format: "TEXT", text: "Order Confirmed!" },
        {
          type: "BODY",
          text: "Hi {{1}}, thank you for your order #{{2}}. Your items are being prepared and will ship shortly.",
          example: { body_text: [["Jane Doe", "ORD-9821"]] },
        },
        { type: "FOOTER", text: "Acme Global Stores" },
        {
          type: "BUTTONS",
          buttons: [
            { type: "QUICK_REPLY", text: "Track Order" },
            { type: "QUICK_REPLY", text: "Contact Support" },
          ],
        },
      ]),
    },
    {
      name: "spring_flash_sale",
      category: "MARKETING",
      language: "en_US",
      status: "APPROVED",
      componentsJson: JSON.stringify([
        {
          type: "HEADER",
          format: "IMAGE",
          example: { header_handle: ["https://images.unsplash.com/photo-1607082348824-0a96f2a4b9da?w=800"] },
        },
        {
          type: "BODY",
          text: "Hello {{1}}! Don't miss out on our Spring Flash Sale. Enjoy up to {{2}} off on all premium products this weekend only!",
          example: { body_text: [["John", "40%"]] },
        },
        { type: "FOOTER", text: "Reply STOP to unsubscribe" },
        {
          type: "BUTTONS",
          buttons: [
            { type: "URL", text: "Shop Sale Now", url: "https://example.com/sale" },
            { type: "QUICK_REPLY", text: "View Catalog" },
          ],
        },
      ]),
    },
    {
      name: "auth_otp_code",
      category: "AUTHENTICATION",
      language: "en_US",
      status: "APPROVED",
      componentsJson: JSON.stringify([
        {
          type: "BODY",
          text: "Your verification code is {{1}}. This code expires in 10 minutes. For your security, do not share this code with anyone.",
          add_security_recommendation: true,
          code_expiration_minutes: 10,
        },
        {
          type: "BUTTONS",
          buttons: [
            { type: "OTP", otp_type: "COPY_CODE", text: "Copy Code" },
          ],
        },
      ]),
    },
    {
      name: "appointment_reminder",
      category: "UTILITY",
      language: "en_US",
      status: "PENDING",
      componentsJson: JSON.stringify([
        { type: "HEADER", format: "TEXT", text: "Upcoming Appointment" },
        {
          type: "BODY",
          text: "Hi {{1}}, this is a friendly reminder for your appointment scheduled on {{2}} at {{3}}.",
          example: { body_text: [["Alice", "Nov 25, 2026", "3:00 PM"]] },
        },
        { type: "FOOTER", text: "Reply CANCEL if you cannot make it." },
        {
          type: "BUTTONS",
          buttons: [{ type: "QUICK_REPLY", text: "Confirm Attendance" }],
        },
      ]),
    },
  ];

  for (const t of templatesData) {
    await prisma.template.upsert({
      where: { id: `seed_${t.name}` },
      update: {},
      create: {
        id: `seed_${t.name}`,
        organizationId: org.id,
        name: t.name,
        category: t.category,
        language: t.language,
        status: t.status,
        componentsJson: t.componentsJson,
      },
    });
  }

  // 5. Contact Groups
  const vipGroup = await prisma.contactGroup.upsert({
    where: { id: "seed_group_vip" },
    update: {},
    create: {
      id: "seed_group_vip",
      organizationId: org.id,
      name: "VIP Platinum Members",
      description: "High-value enterprise customers",
    },
  });

  const newsletterGroup = await prisma.contactGroup.upsert({
    where: { id: "seed_group_newsletter" },
    update: {},
    create: {
      id: "seed_group_newsletter",
      organizationId: org.id,
      name: "Opted-In Newsletter",
      description: "Subscribers opted in for promotions",
    },
  });

  // 6. Contacts
  const contactsData = [
    {
      id: "contact_1",
      name: "Elena Rostova",
      phoneNumber: "+447911123456",
      email: "elena@example.co.uk",
      optInStatus: "OPTED_IN",
      tagsJson: JSON.stringify(["VIP", "UK", "Wholesale"]),
    },
    {
      id: "contact_2",
      name: "David Miller",
      phoneNumber: "+14155552671", // US number (triggers US marketing restriction rule)
      email: "david.m@california.io",
      optInStatus: "OPTED_IN",
      tagsJson: JSON.stringify(["US", "Enterprise"]),
    },
    {
      id: "contact_3",
      name: "Priya Sharma",
      phoneNumber: "+919876543210",
      email: "priya@techindia.org",
      optInStatus: "OPTED_IN",
      tagsJson: JSON.stringify(["APAC", "Retail"]),
    },
    {
      id: "contact_4",
      name: "Carlos Gomez",
      phoneNumber: "+34612345678",
      email: "carlos@iberica.es",
      optInStatus: "OPTED_OUT", // Opted out contact
      tagsJson: JSON.stringify(["EU", "Opted-Out"]),
    },
    {
      id: "contact_5",
      name: "Sophie Dubois",
      phoneNumber: "+33612345678",
      email: "sophie@parisluxe.fr",
      optInStatus: "OPTED_IN",
      tagsJson: JSON.stringify(["EU", "Active"]),
    },
  ];

  for (const c of contactsData) {
    await prisma.contact.upsert({
      where: { id: c.id },
      update: {},
      create: {
        id: c.id,
        organizationId: org.id,
        name: c.name,
        phoneNumber: c.phoneNumber,
        email: c.email,
        optInStatus: c.optInStatus,
        tagsJson: c.tagsJson,
      },
    });

    await prisma.contactGroupMember.upsert({
      where: { contactId_groupId: { contactId: c.id, groupId: vipGroup.id } },
      update: {},
      create: {
        contactId: c.id,
        groupId: vipGroup.id,
      },
    });
  }

  // 7. Conversations & Messages
  // Conversation 1: Elena (Active 24h window)
  const conv1 = await prisma.conversation.upsert({
    where: { organizationId_contactId: { organizationId: org.id, contactId: "contact_1" } },
    update: {},
    create: {
      organizationId: org.id,
      contactId: "contact_1",
      assignedUserId: agent.id,
      status: "OPEN",
      unreadCount: 0,
      lastInboundAt: new Date(Date.now() - 1000 * 60 * 30), // 30 minutes ago (active 24h window)
    },
  });

  const msg1 = await prisma.message.create({
    data: {
      organizationId: org.id,
      conversationId: conv1.id,
      contactId: "contact_1",
      direction: "INBOUND",
      type: "TEXT",
      body: "Hello! Could you tell me if my bulk order #ORD-9821 has been dispatched?",
      status: "READ",
      createdAt: new Date(Date.now() - 1000 * 60 * 30),
    },
  });

  const msg2 = await prisma.message.create({
    data: {
      organizationId: org.id,
      conversationId: conv1.id,
      contactId: "contact_1",
      direction: "OUTBOUND",
      type: "TEXT",
      body: "Hi Elena! Yes, your order was dispatched this morning with DHL tracking #DHL-889921.",
      status: "READ",
      isInside24hWindow: true,
      pricingCategory: "SERVICE",
      createdAt: new Date(Date.now() - 1000 * 60 * 20),
    },
  });

  // Conversation 2: Priya (Active conversation)
  const conv2 = await prisma.conversation.upsert({
    where: { organizationId_contactId: { organizationId: org.id, contactId: "contact_3" } },
    update: {},
    create: {
      organizationId: org.id,
      contactId: "contact_3",
      assignedUserId: admin.id,
      status: "OPEN",
      unreadCount: 1,
      lastInboundAt: new Date(Date.now() - 1000 * 60 * 10),
    },
  });

  await prisma.message.create({
    data: {
      organizationId: org.id,
      conversationId: conv2.id,
      contactId: "contact_3",
      direction: "INBOUND",
      type: "TEXT",
      body: "Can I upgrade my monthly subscription to the Enterprise tier?",
      status: "DELIVERED",
      createdAt: new Date(Date.now() - 1000 * 60 * 10),
    },
  });

  // 8. Generate historical messages for Dashboard charts (Sent, Delivered, Read, Failed over last 7 days)
  const days = [6, 5, 4, 3, 2, 1, 0];
  for (const d of days) {
    const dayDate = new Date(Date.now() - d * 24 * 60 * 60 * 1000);
    const count = 30 + Math.floor(Math.random() * 40);
    for (let i = 0; i < count; i++) {
      const isFailed = Math.random() < 0.04;
      const isRead = !isFailed && Math.random() > 0.3;
      const category = i % 3 === 0 ? "MARKETING" : i % 3 === 1 ? "UTILITY" : "SERVICE";

      await prisma.message.create({
        data: {
          organizationId: org.id,
          contactId: "contact_1",
          direction: "OUTBOUND",
          type: "TEMPLATE",
          body: "Automated business message",
          status: isFailed ? "FAILED" : isRead ? "READ" : "DELIVERED",
          pricingCategory: category,
          errorCode: isFailed ? "131026" : null,
          errorReason: isFailed ? "Message Undeliverable" : null,
          createdAt: dayDate,
        },
      });
    }
  }

  // 9. Chatbot Flow
  await prisma.chatbotFlow.upsert({
    where: { id: "seed_flow_welcome" },
    update: {},
    create: {
      id: "seed_flow_welcome",
      organizationId: org.id,
      name: "Main Welcome & Routing Bot",
      triggerType: "WELCOME",
      isPublished: true,
      nodesJson: JSON.stringify([
        {
          id: "node_1",
          type: "trigger",
          title: "Customer First Message",
          data: { label: "Trigger: Inbound Message" },
        },
        {
          id: "node_2",
          type: "message",
          title: "Welcome Greeting",
          data: { text: "Hello! Welcome to Acme Support. How can we help you today?" },
        },
        {
          id: "node_3",
          type: "buttons",
          title: "Options Menu",
          data: {
            text: "Please select an option:",
            buttons: ["Track Order", "Talk to Agent", "Product Info"],
          },
        },
        {
          id: "node_4",
          type: "handoff",
          title: "Route to Human Agent",
          data: { queue: "General Support" },
        },
      ]),
      edgesJson: JSON.stringify([
        { from: "node_1", to: "node_2" },
        { from: "node_2", to: "node_3" },
        { from: "node_3", to: "node_4", triggerLabel: "Talk to Agent" },
      ]),
    },
  });

  // 10. WhatsApp Calling Log
  await prisma.call.createMany({
    data: [
      {
        organizationId: org.id,
        contactId: "contact_1",
        direction: "OUTBOUND",
        status: "COMPLETED",
        durationSeconds: 185,
        callerNumber: "+15552345678",
        calleeNumber: "+447911123456",
        notes: "Discussed custom enterprise pricing agreement.",
        createdAt: new Date(Date.now() - 1000 * 60 * 120),
      },
      {
        organizationId: org.id,
        contactId: "contact_3",
        direction: "INBOUND",
        status: "COMPLETED",
        durationSeconds: 94,
        callerNumber: "+919876543210",
        calleeNumber: "+15552345678",
        notes: "Technical onboarding assistance call.",
        createdAt: new Date(Date.now() - 1000 * 60 * 300),
      },
      {
        organizationId: org.id,
        contactId: "contact_2",
        direction: "OUTBOUND",
        status: "MISSED",
        durationSeconds: 0,
        callerNumber: "+15552345678",
        calleeNumber: "+14155552671",
        notes: "No answer, left voicemail message.",
        createdAt: new Date(Date.now() - 1000 * 60 * 1440),
      },
    ],
  });

  // 11. Knowledge Base Articles
  const kbArticles = [
    {
      slug: "us-marketing-message-restrictions",
      title: "US Phone Number (+1) Marketing Template Restrictions",
      category: "POLICIES",
      tagsJson: JSON.stringify(["US", "Marketing", "Policy", "131049"]),
      content: `### Marketing Template Restrictions for US & Canada (+1) Numbers

Meta enforces strict ecosystem engagement limits on **Marketing template messages sent to United States and Canadian (+1) phone numbers**.

#### Key Policies:
1. **Error Code 131049 (Healthy Ecosystem Engagement)**:
   - When sending a marketing template to a US recipient who hasn't actively engaged with business messages recently, Meta may reject or drop delivery with error code \`131049\`.
2. **Frequency Capping**:
   - Meta limits how many marketing messages a US WhatsApp user can receive across all businesses within rolling time windows.
3. **Utility and Authentication Exemption**:
   - Order confirmations, appointment reminders, OTP verification codes, and account security alerts are **NOT** subject to marketing caps and deliver reliably.
4. **Best Practice**:
   - Always verify customer opt-in and prefer initiating high-priority transactional communications with Utility templates.`,
    },
    {
      slug: "24-hour-customer-service-window",
      title: "Understanding the 24-Hour Customer Service Window",
      category: "POLICIES",
      tagsJson: JSON.stringify(["24h Window", "Customer Service", "Free-form"]),
      content: `### The 24-Hour Customer Service Window

When a WhatsApp user sends a message to your business, a **24-hour customer service window** opens immediately.

#### Rules:
- **Inside the 24h Window**:
  - You can send **free-form text messages, images, documents, audio, and interactive buttons** without needing pre-approved templates.
  - User-initiated service conversations have discounted or free rates under Meta's tier model.
- **Outside the 24h Window**:
  - Once 24 hours have elapsed without a reply from the customer, you **CANNOT** send free-form messages.
  - Any attempt to send a free-form message will fail with Meta error **131047**.
  - To resume conversation, you **must send an approved WhatsApp Template message**.`,
    },
    {
      slug: "meta-error-codes-troubleshooting",
      title: "WhatsApp Meta Cloud API Error Codes & Troubleshooting",
      category: "TROUBLESHOOTING",
      tagsJson: JSON.stringify(["Errors", "Troubleshooting", "Meta API"]),
      content: `### Common Meta API Error Codes & Solutions

| Error Code | Meaning | Remediation |
|---|---|---|
| **131049** | Ecosystem Engagement / Marketing limit | Recipient reached Meta marketing frequency cap or is in US/Canada. Use Utility template or wait. |
| **131026** | Message undeliverable | The number is not registered on WhatsApp or has blocked your business. |
| **131047** | 24-hour window closed | Send an approved template message instead of a free-form message. |
| **132000** | Template does not exist | Verify template name and language code in your WhatsApp Manager. |
| **132001** | Template paused/rejected | Check template quality rating; edit template to adhere to WhatsApp guidelines. |
| **130429** | Rate limit exceeded | You have exceeded your tier limit (e.g. 1K messages/24h). Distribute sends or request tier upgrade. |
| **131042** | Payment method required | Add a valid credit card or credit line in Meta Business Manager Payments. |`,
    },
    {
      slug: "meta-onboarding-step-by-step",
      title: "Step-by-Step Meta WhatsApp Onboarding Guide",
      category: "ONBOARDING",
      tagsJson: JSON.stringify(["Onboarding", "Meta Setup", "WABA", "Phone Number"]),
      content: `### Step-by-Step Meta WhatsApp Cloud API Setup

1. **Create a Meta Business Account**:
   - Go to [business.facebook.com](https://business.facebook.com) and create or verify your Business Account.
2. **Create a Meta Developer App**:
   - Navigate to [developers.facebook.com](https://developers.facebook.com), create a "Business" type app, and add the **WhatsApp** product.
3. **Add & Verify a Business Phone Number**:
   - Important: The phone number **must not be active on regular WhatsApp or WhatsApp Business mobile apps**. If it is, delete the account in the WhatsApp mobile app first.
   - Verify ownership via SMS/Voice OTP in Meta Business Manager.
4. **Set Up a 6-Digit Two-Step PIN**:
   - Configure a 6-digit registration PIN required for phone number registration.
5. **Generate a Permanent System User Access Token**:
   - In Meta Business Settings > Users > System Users:
   - Create an Admin System User.
   - Assign permissions: \`whatsapp_business_messaging\` and \`whatsapp_business_management\`.
   - Generate a permanent token (select 'Never Expire').
6. **Configure Webhook**:
   - Set Callback URL to \`https://yourdomain.com/api/whatsapp/webhook\`.
   - Set Verify Token matching your portal settings.
   - Subscribe to the \`messages\` field.`,
    },
    {
      slug: "whatsapp-calling-api-guide",
      title: "WhatsApp Business Calling API Guide",
      category: "CALLING",
      tagsJson: JSON.stringify(["Calling", "WebRTC", "Voice"]),
      content: `### WhatsApp Calling for Business

The WhatsApp Calling API enables businesses to receive and initiate high-fidelity voice calls with customers directly within WhatsApp.

#### Eligibility & Restrictions:
- The calling feature requires an approved Phone Number ID with Tier 2 (10K+) messaging limits or explicit Calling API enablement by Meta.
- WebRTC signalling handles real-time audio channels.
- Businesses can set **Business Hours** so incoming calls outside operating windows receive an automated IVR or voicemail prompt.
- In Phase 1, call sessions and statuses are simulated. In Phase 2, real WebRTC endpoints connect to Meta calling gateways.`,
    },
  ];

  for (const art of kbArticles) {
    await prisma.kbArticle.upsert({
      where: { slug: art.slug },
      update: {},
      create: {
        slug: art.slug,
        title: art.title,
        category: art.category,
        content: art.content,
        tagsJson: art.tagsJson,
      },
    });
  }

  // 12. Audit Log
  await prisma.auditLog.create({
    data: {
      organizationId: org.id,
      userId: owner.id,
      userEmail: owner.email,
      action: "INITIAL_DATABASE_SEED",
      entityType: "SYSTEM",
      entityId: org.id,
      detailsJson: JSON.stringify({ message: "Seeded demonstration environment with Mock WhatsApp provider." }),
    },
  });

  console.log("Database seeded successfully!");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });

