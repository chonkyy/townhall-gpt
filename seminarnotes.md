# AWS CendekiAwan Malaysia 3.0 — Amazon Bedrock Development Webinar Notes
**Date:** December 3, 2026  
**Instructor:** Coach Muhammad Andrian Maulana (Technical Trainer at Elite Academy, a subsidiary of Elitery, partnering with AWS)  
**Documentation & Tutorial Portal:** `docs.eliteryacademy.id`  
**AWS Sandbox Portal:** `sandbox.eliteryacademy.id`  

---

## 1. Program Overview & Provided Facilities
Each qualifying team receives two shared resources via email (sent out around Dec 3–4 after submitting the webinar attendance/feedback forms):
1. **Kiro Pro / Enterprise Subscription:** 1-month license with **1,000 credits** shared across the team.
2. **AWS Sandbox Account:** Shared account pre-funded with **$20 USD in credits** to provision AWS infrastructure and call Amazon Bedrock models.
3. **Mandatory AWS Region:** You **must** set your AWS Console region (top-right corner) to **Asia Pacific (Malaysia) / `ap-southeast-5`** before provisioning resources.
4. **Core Project Rule:** Your deployed Amazon Bedrock application **must solve the same problem and follow the same core idea** as your qualifying PartyRock prototype. You may add improvements and extra features, but you cannot pivot to a completely new project idea.
5. **No Manual Coding Required:** Participants from non-IT backgrounds do not need to write code manually; you can prompt Kiro (or any other IDE/agentic coding tool) in natural language to generate, debug, and deploy the codebase.

---

## 2. Step-by-Step Setup & Access Instructions

### A. Installing & Logging Into Kiro IDE
1. Download **Kiro IDE** (supports Windows, macOS, and Linux distributions like Ubuntu).
2. **Free Tier Option (Personal Exploration):**
   * Click **Sign In** -> open link in browser -> sign in with Google, GitHub, or AWS Builder ID.
   * Grants **50 free recurring monthly credits**.
3. **Team Kiro Pro / Enterprise Login (1,000 Credits):**
   * Open Kiro IDE -> click **Sign In** -> open link in browser -> choose **Sign in with your organization**.
   * Enter Start URL: `https://eliteacademy.awsapps.com/start` (referred to in the webinar as `eliteacademy.com` start URL per the `docs.eliteryacademy.id` guide).
   * Select Region: **`ap-southeast-1` (Singapore)** -> click **Continue**.
   * Sign in using the organization credentials emailed to your team and click **Allow Access**.
   * Verify that your account badge shows **Kiro Enterprise** (1,000 credits).
4. **Helpful Kiro IDE Tips:**
   * **Project Folder:** Always open an empty project folder first before generating code.
   * **Modes:** Choose between **Default** (general coding assistance) and **Spec / SDD (Spec-Driven Development)** (plans architecture/specs before generating source code).
   * **Permissions / Autopilot:** When Kiro runs terminal commands (`mkdir`, `cd`, file creation), you can click **Auto / Autopilot** so it executes edits without asking permission on every single step.
   * **Model Selection:** Kiro supports Claude Opus, Claude Sonnet, OpenAI GPT, DeepSeek, Kimi, etc. **Use `Auto` mode** so Kiro automatically picks the optimal model per task—using heavy models like Opus continuously will drain your 1,000 credits too quickly.
   * **Local HTML Preview:** Go to the **Extensions** panel (`Ctrl+Shift+X`), search for and install **Live Preview** (by Microsoft), then right-click any `.html` file and select **Show Preview** to view live UI changes inside Kiro.

### B. Logging Into the AWS Sandbox Account
1. Check your team email for the Sandbox access credentials (username = student email + temporary one-time password) or visit `sandbox.eliteryacademy.id`.
2. Click the **Start URL** -> enter your student email and paste the temporary password.
3. Select your active sandbox account from the list to enter the AWS Management Console.
4. **CRITICAL:** Immediately check the top-right corner of the AWS Console and switch the region to **Malaysia (`ap-southeast-5`)**.

---

## 3. End-to-End Tutorial: Converting PartyRock to an Amazon Bedrock Web App
Reference guide: `docs.eliteryacademy.id` (*"Turn your PartyRock application into a real website in about 2 hours"*).

### Step 1: Audit Your PartyRock Widgets
1. Open your existing PartyRock application and inspect every widget and its configuration:
   * **Input Widgets:** Text inputs, dropdown menus (note all options, default values, whether optional, and placeholder/helpful text).
   * **AI Output Widgets:** Text generators, image generators (note widget names, system prompts/instructions, referenced input widgets using `@widget_name`, and model settings).
   * **Chatbot Widgets:** Note widget name, system instructions, and model selection.
   * *Tip:* If unsure how to describe what your app does or how users interact with it, ask **Whiskers** (PartyRock's built-in assistant) to summarize your app.

### Step 2: Generate a Structured Kiro Prompt Using the AI App Planner
1. Go to `docs.eliteryacademy.id` and open the **AI App Planner** tool.
2. Fill in the general app metadata:
   * PartyRock App Name
   * Target Audience (*"Who is this for?"*)
   * App Description (*"What does the application do?"*)
   * User Workflow (*"How does your user use it?"*)
3. Map each PartyRock widget one by one into the planner:
   * Select widget type (Text Input, Dropdown, AI Output, Image Output, Chatbot).
   * Copy-paste exact widget names, options, instructions/prompts, referenced widgets, and desired models (e.g., Claude Sonnet, Stable Diffusion).
4. Add any extra UI/feature notes (e.g., *"Should have a dark theme"*).
5. Copy the resulting **Generated Kiro Prompt**.

### Step 3: Generate the Application Code in Kiro
1. Create and open a new empty folder in Kiro IDE.
2. Paste the generated prompt into the Kiro chat panel on the right, ensure **Auto** model mode and **Autopilot** are enabled, and send the prompt.
3. Kiro will generate the frontend (HTML/CSS/JS) and backend files (following the tutorial's serverless architecture: **Amazon S3** for static frontend hosting, **Amazon CloudFront** for CDN/HTTPS public URL, **Amazon API Gateway** for REST endpoints, and **AWS Lambda** for serverless backend execution).
   * *Note on Architecture:* You are free to modify the architecture (e.g., deploying as a monolith on an **Amazon EC2** virtual machine instead of serverless Lambda/S3), provided it runs on AWS services and uses Amazon Bedrock for AI inference.

### Step 4: Test & Configure Models in Amazon Bedrock
1. In the AWS Console (region: `ap-southeast-5`), search for **Amazon Bedrock** in the top search bar.
2. Go to **Workbench / Playgrounds** on the left menu to test models:
   * **Available Models:** Entry-level and mid-level models such as **Anthropic Claude Haiku / Sonnet**, **Amazon Nova / Titan**, **Meta Llama**, **DeepSeek**, **Google Gemma (open-source)**, **Qwen**, **Mistral**, **Stability AI**, etc.
   * **Restricted Models:** Expensive flagship models (e.g., Claude Opus) are blocked in the sandbox to prevent teams from exhausting their $20 credit immediately.
   * **Cross-Region Inference:** Because certain frontier models are hosted in major regions (US, Europe, Japan, Australia) rather than directly inside Malaysia (`ap-southeast-5`), use **Global** or **Cross-Region Inference Profiles** so requests from `ap-southeast-5` automatically route to the nearest hosted model (such as Japan or Australia).

### Step 5: Set Up GitHub & Automated Deployment (CI/CD)
1. Create a **GitHub** account and create a new repository (keep it **Private** while configuring secrets so credentials are never leaked).
   * Storing your code on GitHub is also required because your AWS Sandbox expires after the competition; having the repo lets you redeploy later using the tutorial's **Redeploy** guide.
2. Instead of manually uploading files and configuring AWS CLI/Git CLI, you can instruct Kiro directly in chat:
   * Ask Kiro to install **Git CLI** and **AWS CLI** if not already installed on your machine.
   * Ask Kiro to log into AWS SSO / CLI (`login SSO to AWS`) and authenticate with GitHub.
   * Paste your GitHub repository URL into Kiro and prompt it to push your local code to GitHub.
   * Ask Kiro to create the required **IAM Role** for Amazon Bedrock and configure **GitHub Actions** secrets/workflows to deploy the stack to AWS.

### Step 6: Troubleshooting Deployment Errors with Kiro
During the live demo, Coach Adrian encountered several real-world deployment errors in **GitHub Actions** (such as `Error: Could not assume a role`, CloudFormation stack naming conflicts, stack deletion race conditions, and `Access Denied` IAM policy scope errors). His workflow for fixing them:
1. Open the failed **GitHub Actions** run log.
2. Copy the exact error message (and surrounding context/logs).
3. Paste the error directly into Kiro chat and ask Kiro to diagnose and fix it.
4. Kiro performs root-cause analysis, updates the IAM permissions, templates, or code, and commits/pushes the fix to trigger a fresh deployment.
5. Once deployed, retrieve your live public application URL (e.g., your `*.cloudfront.net` URL).

---

## 4. Submission Requirements, Judging Criteria & Deadlines

### Key Dates
* **Dec 4–5, 2026:** Kiro Pro and AWS Sandbox credential emails sent to teams.
* **Tuesday, December 8, 2026:** Final submission deadline *(Note: Coach Adrian's slides stated midnight, while MC Harun stated 12:00 PM afternoon—aim to submit before **12:00 PM on Dec 8** to be safe).*
* **Friday, December 11, 2026:** Top 10 national finalists announced in the WhatsApp group.
* **December 16–18, 2026:** Physical National Hackathon at the **AWS Office in Kuala Lumpur**.

### Three Mandatory Deliverables (Submitted via Google Form in WhatsApp Group)
1. **Live Deployed Application URL:**
   * Hosted on AWS (e.g., CloudFront URL) and powered by Amazon Bedrock.
   * Must implement the same core idea as your PartyRock app.
   * Ensure your GitHub repo and deployed app expose **zero API keys, passwords, or AWS credentials**.
2. **Pitch Deck (PDF):**
   * Recommended slide structure from the handbook:
     * **Problem & Who Has It:** Real problem and what people currently use today.
     * **Solution & Fresh Idea:** How your app solves it innovatively.
     * **Architecture & Model Justification:** System architecture diagram (e.g., CloudFront + S3 + API Gateway + Lambda + Bedrock), which Bedrock model(s) you chose, and *why* you chose them (speed, cost, reasoning capability).
     * **Product Screenshots:** Screenshots of your live Bedrock web app.
     * **Impact & Real-World Usability:** Estimated impact metrics and specific real-world organizations, schools, or communities that can adopt it.
     * **Scalability & Unit Economics:** How it scales to serve many users and estimated cost per user.
     * **One-Line Takeaway:** Clear closing summary.
   * Ensure **no credentials or keys** appear in any screenshots.
3. **Pre-Recorded Demo Video (Maximum 5 Minutes):**
   * Must demonstrate your **live Amazon Bedrock web application** (not your old PartyRock prototype) working end-to-end.
   * Walk through a realistic user story proving ease of use and real-world impact, with clear voiceover narration or captions.

### The 8 Judging Criteria (Each Scored 1–5)
1. **Real Problem:** Addresses a genuine, meaningful problem.
2. **Fresh Idea / Innovation:** Creative and differentiated approach.
3. **Built on AWS:** Effective use of AWS cloud services and well-justified Amazon Bedrock model selection.
4. **Ease of Use:** Intuitive UI that users can navigate without external assistance.
5. **Clear Impact:** Demonstrable, measurable value for end users.
6. **Usable in Real Life:** Practicality and identification of real target organizations/communities.
7. **Scalability:** Technical and economic readiness to serve a larger user base.
8. **Clear Pitch:** Well-structured, persuasive deck and demo video.