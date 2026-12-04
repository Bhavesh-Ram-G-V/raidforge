import React, { useState } from "react";

const API_URL = process.env.REACT_APP_API_URL || "/api";
const WEBHOOK_BASE = "/webhook";

export default function HelpPanel({ open, onClose, activeWorkflowId }) {
  const [expandedNodes, setExpandedNodes] = useState({ twitter: true });

  const toggleNodeFaq = (key) => {
    setExpandedNodes((prev) => ({
      ...prev,
      [key]: !prev[key],
    }));
  };
  return (
    <>
      <div className={`help-panel-backdrop ${open ? "open" : ""}`} onClick={onClose} />
      <div className={`help-panel ${open ? "open" : ""}`}>
        <div className="help-panel-header">
          <h2>📖 Help &amp; Guide</h2>
          <button className="help-panel-close" onClick={onClose} aria-label="Close help">✕</button>
        </div>

        <div className="help-panel-body">

          {/* ── Getting Started ── */}
          <div className="help-section">
            <h3>🚀 Getting Started</h3>
            <p>
              <strong>FlowForge</strong> is a visual workflow automation tool. You connect
              nodes together to automate tasks — like scanning a URL for vulnerabilities and
              sending the PDF report back to your team on Telegram.
            </p>
            <ol>
              <li>Click <strong>"+ New Workflow"</strong> in the Workflows tab (left sidebar).</li>
              <li>Give your workflow a name by clicking on it in the toolbar.</li>
              <li>Drag nodes from the <strong>node palette</strong> (left side of the canvas) onto the canvas.</li>
              <li>Connect nodes by dragging from one node's <strong>bottom handle</strong> to the next node's <strong>top handle</strong>.</li>
              <li>Fill in the fields inside each node.</li>
              <li>Click <strong>Save</strong>, then click <strong>▶ Run</strong> to test.</li>
            </ol>
            <div className="help-callout tip">
              💡 <strong>Tip:</strong> Use the <strong>Templates</strong> tab on the left to load a pre-built workflow in one click!
            </div>
          </div>

          {/* ── Vuln Scanner Workflow ── */}
          <div className="help-section">
            <h3>🔐 Setting Up the Vuln Scanner Bot</h3>
            <p>
              This is the main workflow for your team — they post a URL in your Telegram group
              and receive a PDF vulnerability report automatically.
            </p>

            <h4>Step 1 — Load the Template</h4>
            <p>
              Go to the <strong>Templates</strong> tab (left sidebar) and click{" "}
              <em>"Telegram → Vuln Scanner → Report"</em>. This loads all three nodes pre-connected.
            </p>

            <h4>Step 2 — Add Your Telegram Bot Token</h4>
            <p>
              Go to the <strong>Credentials</strong> tab. Click <em>"+ Add Credential"</em> and fill in:
            </p>
            <ul>
              <li><strong>Name:</strong> My Telegram Bot</li>
              <li><strong>Type:</strong> telegramBot</li>
              <li><strong>Data:</strong> <span className="help-inline-code">{"{"}"botToken": "123456:ABC-DEF..."{"}"}</span></li>
            </ul>
            <div className="help-callout info">
              📱 To create a bot, message <strong>@BotFather</strong> on Telegram and use{" "}
              <span className="help-inline-code">/newbot</span>. Copy the token it gives you.
            </div>

            <h4>Step 3 — Configure the Vuln Scanner Node</h4>
            <p>
              Click on the <strong>Vuln Scanner</strong> node on the canvas and set:
            </p>
            <ul>
              <li><strong>Scanner URL:</strong> The address of your scanner app (e.g. <span className="help-inline-code">http://localhost:5000/scan</span>)</li>
              <li><strong>Target URL:</strong> Leave as <span className="help-inline-code">{"{{payload.text}}"}</span> — this automatically uses the URL your team posts in Telegram.</li>
            </ul>

            <h4>Step 4 — Register the Telegram Webhook</h4>
            <p>After saving the workflow, copy the Webhook URL below and register it with Telegram:</p>

            {activeWorkflowId && (
              <div className="webhook-url-box">
                {`${WEBHOOK_BASE}/webhook/telegram/${activeWorkflowId}`}
              </div>
            )}

            <p>Run this command in your terminal (replace TOKEN and the URL):</p>
            <pre className="help-code">{`curl "https://api.telegram.org/bot<YOUR_TOKEN>/setWebhook?url=<WEBHOOK_URL>"`}</pre>

            <div className="help-callout warning">
              ⚠️ <strong>Local testing:</strong> Telegram can only call public URLs. Use{" "}
              <span className="help-inline-code">ngrok</span> to expose your local server:
              <pre className="help-code" style={{marginTop: 8}}>{`ngrok http 3001\n# Then use the https://xxxx.ngrok.io URL`}</pre>
            </div>

            <h4>Step 5 — Test It!</h4>
            <ol>
              <li>Have a team member post a URL (e.g. <span className="help-inline-code">https://testsite.com</span>) in your Telegram group.</li>
              <li>The bot triggers automatically.</li>
              <li>The scanner scans the URL.</li>
              <li>The PDF report is sent back to the group.</li>
            </ol>
            <div className="help-callout tip">
              ✅ Check the <strong>Executions</strong> tab on the right to see if the workflow ran successfully and view any errors.
            </div>
          </div>

          {/* ── Node Reference ── */}
          <div className="help-section">
            <h3>🔧 Node Reference</h3>

            <h4>
              <span className="help-node-badge" style={{background:"rgba(124,58,237,0.2)", color:"#a78bfa"}}>⚡ Manual Trigger</span>
            </h4>
            <p>Starts a workflow manually when you click <strong>▶ Run</strong>. Good for testing.</p>

            <h4>
              <span className="help-node-badge" style={{background:"rgba(26,122,191,0.2)", color:"#60a5fa"}}>📩 Telegram Bot Trigger</span>
            </h4>
            <p>
              Starts automatically when someone posts a message in your Telegram group.
              The message text is available as <span className="help-inline-code">{"{{payload.text}}"}</span>.
              The chat ID is available as <span className="help-inline-code">{"{{payload.chatId}}"}</span>.
            </p>

            <h4>
              <span className="help-node-badge" style={{background:"rgba(220,38,38,0.2)", color:"#f87171"}}>🔍 Vuln Scanner</span>
            </h4>
            <p>
              Calls your vulnerability scanner web app with a URL. Returns the PDF report as
              base64 data (<span className="help-inline-code">{"{{outputs.<nodeId>.pdfBase64}}"}</span>).
              Supports scanners that return a binary PDF or a JSON with a <span className="help-inline-code">reportUrl</span>.
            </p>

            <h4>
              <span className="help-node-badge" style={{background:"rgba(34,158,217,0.2)", color:"#38bdf8"}}>✈️ Telegram</span>
            </h4>
            <p>Two actions:</p>
            <ul>
              <li><strong>Send Message</strong> — sends a text message to a chat/group.</li>
              <li><strong>Send Document (PDF)</strong> — sends a PDF file. Use the base64 output from the Vuln Scanner node.</li>
            </ul>

            <h4>
              <span className="help-node-badge" style={{background:"rgba(10,102,194,0.2)", color:"#0a66c2"}}>👔 LinkedIn</span>
            </h4>
            <p>
              Posts content to LinkedIn. Automatically supports bolding, formatting, and @mentions (e.g. "@company"). 
              Requires you to <strong>Connect with LinkedIn</strong> in the Credentials tab.
            </p>

            <h4>
              <span className="help-node-badge" style={{background:"rgba(24,119,242,0.2)", color:"#1877F2"}}>📘 Facebook</span>
            </h4>
            <p>
              Posts text or links to a managed Facebook Page. 
              Requires you to <strong>Connect with Facebook</strong> in the Credentials tab.
            </p>

            <h4>
              <span className="help-node-badge" style={{background:"rgba(225,48,108,0.2)", color:"#E1306C"}}>📸 Instagram</span>
            </h4>
            <p>
              Posts an image and caption to an Instagram Professional Account linked to a Facebook Page.
              Requires you to <strong>Connect with Facebook</strong> in the Credentials tab.
            </p>

            <h4>
              <span className="help-node-badge" style={{background:"rgba(74,21,75,0.2)", color:"rgb(168,85,247)"}}>💬 Slack Bot Trigger</span>
            </h4>
            <p>
              Starts the workflow when a message is posted in a Slack channel.
              Requires Slack API credentials (Bot Token, Signing Secret).
            </p>

            <h4>
              <span className="help-node-badge" style={{background:"rgba(234,88,12,0.2)", color:"#fb923c"}}>📧 Email</span>
            </h4>
            <p>Sends an email via SMTP. Requires email credentials (host, user, password).</p>

            <h4>
              <span className="help-node-badge" style={{background:"rgba(234,88,12,0.2)", color:"#fb923c"}}>📨 Email Trigger</span>
            </h4>
            <p>
              Polls an IMAP mailbox every 60 seconds for new emails. When a matching email arrives,
              the workflow starts automatically. Requires IMAP credentials.
            </p>

            <h4>
              <span className="help-node-badge" style={{background:"rgba(74,21,75,0.2)", color:"rgb(168,85,247)"}}>💬 Slack</span>
            </h4>
            <p>Sends a message to a Slack channel. Requires Slack API credentials (Bot Token).</p>

            <h4>
              <span className="help-node-badge" style={{background:"rgba(5,150,105,0.2)", color:"#34d399"}}>🤖 AI Response</span>
            </h4>
            <p>
              Generates text using an LLM (OpenAI, Anthropic, or compatible API). Set the provider,
              model, and prompt in the node fields. Requires an AI API credential.
            </p>

            <h4>
              <span className="help-node-badge" style={{background:"rgba(55,65,81,0.2)", color:"#9ca3af"}}>📝 Debug Logger</span>
            </h4>
            <p>
              Logs data to the server console and includes it in execution results. Useful
              for debugging workflows — place it anywhere to inspect the data flowing through.
            </p>
          </div>

          {/* ── Expressions ── */}
          <div className="help-section">
            <h3>💬 Expression &amp; Node Data Reference Guide</h3>
            <p>
              Expressions allow nodes to dynamically pass data to one another. Wrap any expression inside double curly braces: <span className="help-inline-code">{"{{ ... }}"}</span>.
            </p>

            <h4>1. Anatomy of an Expression</h4>
            <p>
              Take this example: <span className="help-inline-code">{"{{outputs.node_inv_2.files.0.name}}"}</span>. Here is how every piece works:
            </p>
            <ul>
              <li><strong>outputs</strong> — Specifies you are pulling data from a previous node's result.</li>
              <li><strong>node_inv_2</strong> — The <em>Node ID</em> of the source node (shown in grey under each node on the canvas, e.g. <span className="help-inline-code">node-1</span> or <span className="help-inline-code">node_inv_2</span>).</li>
              <li><strong>files</strong> — The property/object key produced by that node (e.g. Google Drive lists files under <span className="help-inline-code">files</span>).</li>
              <li><strong>0</strong> — The array index number (<span className="help-inline-code">0</span> is the 1st item, <span className="help-inline-code">1</span> is the 2nd item).</li>
              <li><strong>name</strong> — The field key inside that item (e.g. <span className="help-inline-code">name</span>, <span className="help-inline-code">id</span>, <span className="help-inline-code">createdTime</span>, <span className="help-inline-code">webViewLink</span>).</li>
            </ul>

            <h4>2. Google Sheets &amp; Tracker Format (2D Array)</h4>
            <p>
              Google Sheets nodes expect data as a <strong>2D JSON Array of Rows and Columns</strong>: <span className="help-inline-code">[["col1", "col2", "col3"]]</span>.
            </p>
            <p>To append a row with Google Drive file details (like in your tracker workflow), paste this exact pattern into the <strong>Values</strong> field:</p>
            <pre className="help-code">{`[
  [
    "{{outputs.node_inv_2.files.0.name}}",
    "{{outputs.node_inv_2.files.0.id}}",
    "{{outputs.node_inv_2.files.0.createdTime}}",
    "{{outputs.node_inv_2.files.0.webViewLink}}"
  ]
]`}</pre>
            <div className="help-callout tip">
              💡 <strong>Why the double brackets <span className="help-inline-code">[[ ... ]]</span>?</strong><br/>
              - Outer brackets <span className="help-inline-code">[ ]</span> represent the list of rows.<br/>
              - Inner brackets <span className="help-inline-code">[ "A", "B" ]</span> represent the columns in a single row.
            </div>

            <h4>3. Common Triggers &amp; Node Output Cheat Sheet</h4>
            
            <p><strong>Trigger Payloads (use <span className="help-inline-code">payload.xxx</span>):</strong></p>
            <ul>
              <li><span className="help-inline-code">{"{{payload.text}}"}</span> — Message text (Telegram / Slack)</li>
              <li><span className="help-inline-code">{"{{payload.chatId}}"}</span> — Telegram Chat / Group ID</li>
              <li><span className="help-inline-code">{"{{payload.from}}"}</span> — Sender email address or username</li>
              <li><span className="help-inline-code">{"{{payload.subject}}"}</span> — Email Subject (Email Trigger)</li>
              <li><span className="help-inline-code">{"{{payload.body}}"}</span> — Email Body text (Email Trigger)</li>
            </ul>

            <p><strong>Google Drive (<span className="help-inline-code">google_drive</span>):</strong></p>
            <ul>
              <li><span className="help-inline-code">{"{{outputs.<nodeId>.files.0.name}}"}</span> — Name of 1st file</li>
              <li><span className="help-inline-code">{"{{outputs.<nodeId>.files.0.id}}"}</span> — Google Drive File ID</li>
              <li><span className="help-inline-code">{"{{outputs.<nodeId>.files.0.createdTime}}"}</span> — ISO Created Timestamp</li>
              <li><span className="help-inline-code">{"{{outputs.<nodeId>.files.0.webViewLink}}"}</span> — Direct link to view file</li>
              <li><span className="help-inline-code">{"{{outputs.<nodeId>.content}}"}</span> — Extracted text content (Read File action)</li>
            </ul>

            <p><strong>Google Sheets (<span className="help-inline-code">google_sheets</span>):</strong></p>
            <ul>
              <li><span className="help-inline-code">{"{{outputs.<nodeId>.values.0.0}}"}</span> — Value at Row 1, Column A (Read Rows)</li>
              <li><span className="help-inline-code">{"{{outputs.<nodeId>.updatedRange}}"}</span> — Range updated (Append/Update Rows)</li>
            </ul>

            <p><strong>AI Response (<span className="help-inline-code">ai</span>):</strong></p>
            <ul>
              <li><span className="help-inline-code">{"{{outputs.<nodeId>.response}}"}</span> — Text response generated by AI model</li>
            </ul>

            <p><strong>HTTP Request (<span className="help-inline-code">http</span>):</strong></p>
            <ul>
              <li><span className="help-inline-code">{"{{outputs.<nodeId>.data}}"}</span> — Full response JSON object</li>
              <li><span className="help-inline-code">{"{{outputs.<nodeId>.data.yourKey}}"}</span> — Specific field from API response</li>
            </ul>

            <p><strong>Vulnerability Scanner (<span className="help-inline-code">vuln_scanner</span>):</strong></p>
            <ul>
              <li><span className="help-inline-code">{"{{outputs.<nodeId>.pdfBase64}}"}</span> — Base64 encoded PDF report</li>
              <li><span className="help-inline-code">{"{{outputs.<nodeId>.reportUrl}}"}</span> — URL of generated report</li>
            </ul>

            <h4>4. Built-in Dates &amp; Fallbacks</h4>
            <ul>
              <li><span className="help-inline-code">{"{{$today}}"}</span> — Current date (<span className="help-inline-code">YYYY-MM-DD</span>)</li>
              <li><span className="help-inline-code">{"{{$yesterday}}"}</span> — Yesterday's date</li>
              <li><span className="help-inline-code">{"{{$today('DD/MM/YYYY')}}"}</span> — Custom date format</li>
              <li><span className="help-inline-code">{"{{outputs.nodeId.field || 'Default Value'}}"}</span> — Fallback if empty or undefined</li>
            </ul>

            <div className="help-callout info">
              💡 <strong>Node ID Tip:</strong> Look at the bottom-left tag of any node box on your canvas to see its exact Node ID (e.g. <span className="help-inline-code">node_inv_2</span>).
            </div>
          </div>


          {/* ── Credentials ── */}
          <div className="help-section">
            <h3>🔑 Managing Credentials</h3>
            
            <h4>One-Click Authentication (Recommended)</h4>
            <p>
              The easiest way to connect your accounts is using the <strong>Connect</strong> buttons at the top of the Credentials tab:
            </p>
            <ul>
              <li><strong>Google:</strong> Connects Google Docs, Drive, Sheets, and Calendar nodes.</li>
              <li><strong>LinkedIn:</strong> Connects the LinkedIn node.</li>
              <li><strong>Facebook:</strong> Connects both the Facebook and Instagram nodes (for any pages you manage).</li>
            </ul>
            <p>Once connected, you don't need to manually configure API keys for these nodes. FlowForge handles it automatically!</p>

            <h4>Manual API Credentials</h4>
            <p>
              For other services, credentials store API keys, passwords, and tokens securely. They are encrypted at rest.
            </p>
            <ol>
              <li>Go to the <strong>Credentials</strong> tab in the left sidebar.</li>
              <li>Scroll down to <strong>Other API Credentials</strong>.</li>
              <li>Fill in a <strong>Name</strong> (e.g. "My Telegram Bot"), <strong>Type</strong> (e.g. <span className="help-inline-code">telegramBot</span>), and <strong>Data</strong> as a JSON object.</li>
              <li>Click <strong>💾 Save Credential</strong>.</li>
            </ol>
            <p>Common manual credential types:</p>
            <ul>
              <li><span className="help-inline-code">telegramBot</span> — <span className="help-inline-code">{"{"}"botToken": "123:abc"{"}"}</span></li>
              <li><span className="help-inline-code">imap</span> — <span className="help-inline-code">{"{"}"user": "a@b.com", "pass": "xxx", "host": "imap.gmail.com"{"}"}</span></li>
              <li><span className="help-inline-code">slackApi</span> — <span className="help-inline-code">{"{"}"botToken": "xoxb-..."{"}"}</span></li>
              <li><span className="help-inline-code">aiApi</span> — <span className="help-inline-code">{"{"}"apiKey": "sk-...", "baseUrl": "https://api.openai.com"{"}"}</span></li>
            </ul>
          </div>

          {/* ── Templates ── */}
          <div className="help-section">
            <h3>📋 Templates</h3>
            <p>
              Templates let you save and reuse workflows. There are two kinds:
            </p>
            <ul>
              <li><strong>Built-in Templates</strong> — pre-installed example workflows you can load with one click (e.g. "Telegram → Vuln Scanner → Report").</li>
              <li><strong>Saved Templates</strong> — workflows you save yourself. Can be <strong>Private</strong> (only visible to you) or <strong>Public</strong> (visible to all users).</li>
            </ul>
            <p>To save a workflow as a template, click <strong>📋 Save Template</strong> in the toolbar while viewing a workflow.</p>
          </div>

          {/* ── Run Commands ── */}
          <div className="help-section">
            <h3>⚙️ How to Run FlowForge</h3>

            <h4>Option A — Docker (Easiest)</h4>
            <pre className="help-code">{`cd /home/aamir/Projects/like_n8n
docker-compose up --build

# Open: http://localhost:3000`}</pre>

            <h4>Option B — Without Docker</h4>
            <pre className="help-code">{`# Terminal 1: Start databases
docker-compose up postgres redis

# Terminal 2: Backend API
cd backend && npm run dev

# Terminal 3: Background Worker
cd backend && npm run worker

# Terminal 4: Frontend
cd frontend && npm start

# Open: http://localhost:3000`}</pre>

            <div className="help-callout tip">
              🔑 Copy <span className="help-inline-code">backend/.env.example</span> to{" "}
              <span className="help-inline-code">backend/.env</span> and fill in your database
              credentials before starting.
            </div>
          </div>

          {/* ── General & Node FAQs ── */}
          <div className="help-section">
            <h3>❓ General FAQ &amp; Troubleshooting</h3>

            <h4>My bot isn't triggering when I post in the group.</h4>
            <p>
              Make sure you: (1) added the bot to the group as admin, (2) registered the webhook
              correctly with Telegram, (3) your server is reachable from the internet (use ngrok
              for local testing).
            </p>

            <h4>The scanner node says "No PDF data found".</h4>
            <p>
              Check that your scanner returns a binary PDF (<span className="help-inline-code">Content-Type: application/pdf</span>) or
              JSON with a <span className="help-inline-code">reportUrl</span> field. Check the execution log for the raw response.
            </p>

            <h4>Can I add my own nodes?</h4>
            <p>
              Yes! Create a new file in <span className="help-inline-code">backend/src/engine/nodes/</span> following
              the same pattern as the existing nodes. The registry loads all JS files automatically on startup.
            </p>

            <h4>How do I share this with my team?</h4>
            <p>
              Run with Docker and expose port 3000. Or deploy to any VPS/server. Set the{" "}
              <span className="help-inline-code">REACT_APP_API_URL</span> environment variable in the frontend
              to point to your server's API.
            </p>

            <h4>I get a blank screen when I open the app.</h4>
            <p>
              This is usually caused by a JavaScript runtime error. Hard refresh with Ctrl+Shift+R or check database migrations.
            </p>

            <h3 style={{ marginTop: 24 }}>🛠️ Node Specific Troubleshooting &amp; FAQs</h3>
            <p style={{ fontSize: 12, color: "var(--text-muted)", marginBottom: 12 }}>
              Click on a node heading below to expand its common errors and solutions:
            </p>

            <div className="faq-accordion-list">

              {/* ── Twitter / X Node ── */}
              <div className={`faq-accordion-item ${expandedNodes.twitter ? "expanded" : ""}`}>
                <div className="faq-accordion-header" onClick={() => toggleNodeFaq("twitter")}>
                  <div className="faq-accordion-title">
                    <span>🐦 Twitter / X Node</span>
                  </div>
                  <span className="faq-accordion-icon">▼</span>
                </div>
                {expandedNodes.twitter && (
                  <div className="faq-accordion-body">
                    <div className="faq-qa-group">
                      <div className="faq-question">❌ Twitter API error 402: "credits depleted"</div>
                      <div className="faq-answer">
                        <strong>Cause:</strong> Your Twitter Developer App is either a Standalone App (not assigned to a Project), placed in a <em>Pay Per Use</em> project without loaded balance, or reached the 500 tweet/month Free tier limit.<br/>
                        <strong>Solution:</strong> Go to <span className="help-inline-code">developer.x.com</span> &rarr; Projects &amp; Apps &rarr; Move your app into a <strong>Free</strong> Project (e.g. <em>Default Project</em>), or add billing credits if using <em>Pay Per Use</em>.
                      </div>
                    </div>

                    <div className="faq-qa-group">
                      <div className="faq-question">❌ Twitter API error 401: "Unauthorized"</div>
                      <div className="faq-answer">
                        <strong>Cause:</strong> (1) Access tokens were generated before setting app permissions to "Read &amp; Write". (2) Client ID/Secret from OAuth 2.0 were used instead of OAuth 1.0a keys.<br/>
                        <strong>Solution:</strong> Go to App Settings &rarr; User authentication &rarr; set permissions to <strong>Read and write</strong>. Then go to <strong>OAuth 1.0 Keys</strong> &rarr; click <strong>Regenerate</strong> for Consumer Key &amp; Secret and <strong>Generate</strong> for Access Token &amp; Secret.
                      </div>
                    </div>

                    <div className="faq-qa-group">
                      <div className="faq-question">❌ TypeError: fetch failed / Connection Timeout</div>
                      <div className="faq-answer">
                        <strong>Cause:</strong> ISP, local firewall, or network provider blocking/resetting SSL connections to <span className="help-inline-code">api.twitter.com:443</span>.<br/>
                        <strong>Solution:</strong> Turn on a VPN, switch to a mobile hotspot/different Wi-Fi network, or whitelist <span className="help-inline-code">api.twitter.com</span> on your firewall.
                      </div>
                    </div>

                    <div className="faq-qa-group">
                      <div className="faq-question">❌ Unknown Twitter action: createTweet</div>
                      <div className="faq-answer">
                        <strong>Cause:</strong> The node action passed <span className="help-inline-code">createTweet</span> instead of <span className="help-inline-code">postTweet</span>.<br/>
                        <strong>Solution:</strong> Both action names are now automatically supported by FlowForge backend natively.
                      </div>
                    </div>

                    <div className="faq-qa-group">
                      <div className="faq-question">❌ "Not a valid URL format" in Twitter Developer Portal</div>
                      <div className="faq-answer">
                        <strong>Cause:</strong> Leaving partial <span className="help-inline-code">https://</span> text in optional fields or using non-HTTPS URLs for Website URL.<br/>
                        <strong>Solution:</strong> Enter <span className="help-inline-code">https://example.com/callback</span> as Callback URI, <span className="help-inline-code">https://example.com</span> as Website URL, and clear all optional fields (Organization, TOS, Privacy) completely.
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* ── WhatsApp Node ── */}
              <div className={`faq-accordion-item ${expandedNodes.whatsapp ? "expanded" : ""}`}>
                <div className="faq-accordion-header" onClick={() => toggleNodeFaq("whatsapp")}>
                  <div className="faq-accordion-title">
                    <span>🟢 WhatsApp Node (Cloud API)</span>
                  </div>
                  <span className="faq-accordion-icon">▼</span>
                </div>
                {expandedNodes.whatsapp && (
                  <div className="faq-accordion-body">
                    <div className="faq-qa-group">
                      <div className="faq-question">❓ Do I need to complete "Step 2. Production setup"?</div>
                      <div className="faq-answer">
                        <strong>For Testing:</strong> No! Click on <strong>Step 1. Try it out</strong> in Meta Developer Console. Meta gives you a free <em>Temporary Access Token</em> and a test <em>Phone Number ID</em> to test instantly.<br/>
                        <strong>For Live Production:</strong> Yes, Step 2 is where you register a real phone number and configure production webhooks.
                      </div>
                    </div>

                    <div className="faq-qa-group">
                      <div className="faq-question">❌ WhatsApp API error 400 / Invalid recipient number</div>
                      <div className="faq-answer">
                        Ensure the phone number includes the country code with NO leading plus sign or special characters (e.g. <span className="help-inline-code">14155552671</span> or <span className="help-inline-code">919876543210</span>).
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* ── Facebook & Instagram Node ── */}
              <div className={`faq-accordion-item ${expandedNodes.meta ? "expanded" : ""}`}>
                <div className="faq-accordion-header" onClick={() => toggleNodeFaq("meta")}>
                  <div className="faq-accordion-title">
                    <span>📸 Instagram &amp; Facebook Nodes</span>
                  </div>
                  <span className="faq-accordion-icon">▼</span>
                </div>
                {expandedNodes.meta && (
                  <div className="faq-accordion-body">
                    <div className="faq-qa-group">
                      <div className="faq-question">❌ Requires instagram_content_publish permission</div>
                      <div className="faq-answer">
                        Ensure your Facebook Page is connected to an Instagram Professional (Business or Creator) Account. Then reconnect with Facebook in the Credentials tab.
                      </div>
                    </div>
                    <div className="faq-qa-group">
                      <div className="faq-question">❌ Page Access Token is required</div>
                      <div className="faq-answer">
                        Go to Credentials &rarr; Click <strong>Connect with Facebook</strong> to automatically grant token permissions for your managed pages.
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* ── Telegram Node ── */}
              <div className={`faq-accordion-item ${expandedNodes.telegram ? "expanded" : ""}`}>
                <div className="faq-accordion-header" onClick={() => toggleNodeFaq("telegram")}>
                  <div className="faq-accordion-title">
                    <span>✈️ Telegram &amp; Telegram Trigger Node</span>
                  </div>
                  <span className="faq-accordion-icon">▼</span>
                </div>
                {expandedNodes.telegram && (
                  <div className="faq-accordion-body">
                    <div className="faq-qa-group">
                      <div className="faq-question">❌ Bot is not responding to group messages</div>
                      <div className="faq-answer">
                        Make sure: (1) You added the bot as Administrator in your group, (2) Disabled privacy mode in @BotFather via <span className="help-inline-code">/setprivacy</span>, (3) Registered the public Webhook URL.
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* ── Email & IMAP Node ── */}
              <div className={`faq-accordion-item ${expandedNodes.email ? "expanded" : ""}`}>
                <div className="faq-accordion-header" onClick={() => toggleNodeFaq("email")}>
                  <div className="faq-accordion-title">
                    <span>📧 Email &amp; Email Trigger Node</span>
                  </div>
                  <span className="faq-accordion-icon">▼</span>
                </div>
                {expandedNodes.email && (
                  <div className="faq-accordion-body">
                    <div className="faq-qa-group">
                      <div className="faq-question">❌ Invalid login / Authentication failed (Gmail / Outlook)</div>
                      <div className="faq-answer">
                        Standard account passwords will fail if 2-Factor Auth is enabled. Generate an <strong>App Password</strong> in your Google or Microsoft security settings and use it as the password.
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* ── LinkedIn Node ── */}
              <div className={`faq-accordion-item ${expandedNodes.linkedin ? "expanded" : ""}`}>
                <div className="faq-accordion-header" onClick={() => toggleNodeFaq("linkedin")}>
                  <div className="faq-accordion-title">
                    <span>👔 LinkedIn Node</span>
                  </div>
                  <span className="faq-accordion-icon">▼</span>
                </div>
                {expandedNodes.linkedin && (
                  <div className="faq-accordion-body">
                    <div className="faq-qa-group">
                      <div className="faq-question">❌ 401 Unauthorized / Access token expired</div>
                      <div className="faq-answer">
                        LinkedIn access tokens expire periodically. Click <strong>Connect with LinkedIn</strong> in Credentials to refresh your token in one click.
                      </div>
                    </div>
                  </div>
                )}
              </div>

            </div>
          </div>

        </div>
      </div>
    </>
  );
}
