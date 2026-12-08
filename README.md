# HOME CHEF — Multi-HomeChef Marketplace

A functional internship MVP built with FastAPI, SQLite, HTML, CSS and JavaScript.
It supports customer and homechef accounts, individual chef profiles, menu publishing,
food browsing, a customer basket, order placement, order history and chef order-status updates.

## Requirements
- Python 3.10+
- Internet connection for Google Fonts and the remote food photography used in the design.

## Run on Windows (VS Code)
1. Extract `HOME_CHEF.zip`.
2. Open the extracted `HOME_CHEF` folder in VS Code.
3. Open Terminal → New Terminal.
4. (Recommended) Create a virtual environment:
   ```bash
   python -m venv venv
   venv\Scripts\activate
   ```
5. Install packages:
   ```bash
   pip install -r requirements.txt
   ```
6. Start the backend:
   ```bash
   uvicorn main:app --reload
   ```
7. Open this website in your browser:
   `http://127.0.0.1:8000`
8. FastAPI interactive API documentation:
   `http://127.0.0.1:8000/docs`

## Quick test
1. Register a HomeChef account and log in.
2. Add dishes from the Chef Dashboard.
3. Log out.
4. Register a Customer account and log in.
5. Discover chefs, open a chef menu, add dishes to basket, enter delivery address and place an order.
6. Log out and log back in as the HomeChef to accept/update the order status.

## Project structure
```
HOME_CHEF/
  main.py
  requirements.txt
  README.md
  static/
    index.html
    style.css
    app.js
```

## Important notes
- The SQLite database (`homechef.db`) is created automatically on first run.
- This is a working local MVP for an internship demonstration, not a production deployment.
- Before public launch, add HTTPS, secure cookie-based sessions or expiring tokens, stronger password policy,
  rate limiting, email/phone verification, privacy controls, image upload/storage, payment integration,
  delivery management, input validation and database migrations.
- Menu photos accept public image URLs. This version does not upload image files.
- Orders are recorded in the local database; no real payment gateway or delivery partner is connected.
- AI chat assistant is intentionally not included in this version.
