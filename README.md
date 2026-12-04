# WAYTELGRM

A multilingual messaging platform designed so people can communicate in their own languages.

## Current foundation

- React + TypeScript + Vite application shell.
- Responsive Arabic-first interface with RTL support.
- Supabase client connected to the dedicated WAYTELGRM project.
- Phone OTP sign-in and profile bootstrap.
- Direct conversations, message history and live message refresh.
- Installable Progressive Web App (PWA) shell for supported browsers.

## Run locally

Requires Node.js 22.12 or newer.

```bash
npm install
cp .env.example .env
npm run dev
```

Open the local URL printed by Vite.

## Build

```bash
npm run build
npm run preview
```

## Supabase

Project: https://supabase.com/dashboard/project/bqtvmhbrspdsihzrvcin

The frontend uses only the publishable API key. Never put a Supabase secret or service-role key in browser code.

Before phone login can work, enable Phone in Supabase Authentication and configure an SMS provider and its credentials in the Supabase dashboard. OTP delivery is not configured by this repository.

Database tables currently used:
- `profiles`
- `conversations`
- `conversation_members`
- `messages`
- `message_translations`

Row Level Security is enabled. Access is limited by authenticated identity and conversation membership.

## Translation status

The interface is prepared to display stored translations when available. Automatic translation generation is not implemented yet and requires a protected server-side translation function and provider credentials.

## Install on a phone

Deploy the built `dist` directory to an HTTPS host. In a supported browser, use **Add to Home Screen / Install app**. Native Android/iOS packaging can be added later with Capacitor.

## Security notes

- No service-role or secret key is shipped to the browser.
- Phone OTP depends on Supabase Auth and a configured SMS provider.
- Do not disable RLS to make the app work.
