# Nyx Store

Nyx Store is a responsive e-commerce storefront built with plain HTML, CSS, and JavaScript. It includes product browsing, cart management, account sign-in, checkout, promo codes, order history, Paystack checkout integration, and dark mode.

The app uses `json-server` as a lightweight mock backend and stores products, carts, users, and orders in `data.json`.

## Features

- Product search, category filtering, sorting, and stock indicators
- Persistent shopping cart with quantity controls
- Registration and login with local session storage
- Checkout with delivery information
- Promo codes: `NYX10` (10% off) and `WELCOME15` (15% off)
- Paystack payment UI and pay-on-delivery option
- Order confirmation and order history
- Responsive layout and saved light/dark theme preference

## Tech Stack

- HTML5 and vanilla JavaScript
- Tailwind CSS, compiled into `tailwind.css`
- Node.js
- `json-server` 0.17

## Prerequisites

- Node.js 18 or newer
- npm

## Run Locally

1. Install dependencies:

   ```bash
   npm install
   ```

2. Start the app and API:

   ```bash
   npm start
   ```

3. Open [http://localhost:3000](http://localhost:3000).

The server also exposes the same app at the `/` route and the mock REST API on port `3000`.

## Demo Account

The repository includes a sample account in `data.json`:

- Email: `demo@nyxstore.example`

The password is not documented in the repository. You can create a local account from `signup.html`.

## API and Data

`data.json` is the mock database and contains the following resources:

- `/products`
- `/cart`
- `/orders`
- `/users`

Example requests:

```bash
curl http://localhost:3000/products
curl http://localhost:3000/cart
curl http://localhost:3000/orders
curl http://localhost:3000/health
```

`/data.json`, `/package.json`, `/package-lock.json`, and `/server.js` are blocked by the server middleware.

## Configuration

API routing is managed in `config.js`.

For local development, the app uses `http://localhost:3000`. In any non-local browser hostname, it currently uses `https://nyx-store-api.onrender.com`.

Before deploying the frontend to another host, replace that placeholder URL with your deployed backend URL:

```js
return 'https://your-backend.example.com';
```

Set the server port through the `PORT` environment variable when deploying. If `PORT` is not set, it defaults to `3000`.

To configure Paystack, replace `PAYSTACK_PUBLIC_KEY` in `checkout.js` with a valid public test or live key. Use Paystack test keys for development and keep secret keys on a server-side integration only.

## Project Structure

```text
index.html       Storefront and product catalog
login.html       Login page
signup.html      Account registration page
account.html     Logged-in account overview
checkout.html    Cart checkout and payment
success.html     Order confirmation
orders.html      Customer order history

script.js        Catalog, search, cart, and theme UI behavior
auth.js          Client-side registration and login helpers
checkout.js      Checkout, pricing, promo, and order behavior
success.js       Order confirmation behavior
theme.js         Dark-mode toggle behavior
config.js        Frontend API URL configuration

server.js        json-server startup and health route
data.json        Mock products, cart, orders, and users
tailwind.css     Compiled Tailwind stylesheet
tailwind.config.js
tw-input.css     Tailwind source directives
```

## Deployment Notes

Deploy `server.js` and the repository files to a Node.js host. Use a persistent disk or a database-backed service in production because `json-server` writes changes back to `data.json` and is intended for development and demos.

This project is a frontend/mock-backend demo, not a production authentication or payment system. The demo authentication stores password hashes in `data.json`, and `json-server` does not provide secure authorization. Replace authentication and order storage with protected server-side services before using real customer data or processing real payments.
