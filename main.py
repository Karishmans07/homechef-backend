from fastapi import FastAPI, HTTPException, Depends, Header
from fastapi.staticfiles import StaticFiles
from fastapi.responses import FileResponse
from pydantic import BaseModel, Field
from typing import Optional, List
import sqlite3, hashlib, secrets, json

DB = "homechef.db"
app = FastAPI(title="HOME CHEF Marketplace")

def db():
    con = sqlite3.connect(DB)
    con.row_factory = sqlite3.Row
    return con

def init_db():
    con = db()
    con.executescript("""
    CREATE TABLE IF NOT EXISTS users(
      id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL,
      email TEXT UNIQUE NOT NULL, phone TEXT NOT NULL,
      password TEXT NOT NULL, role TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS chefs(
      id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER UNIQUE,
      qualification TEXT, experience TEXT, address TEXT, bio TEXT
    );
    CREATE TABLE IF NOT EXISTS foods(
      id INTEGER PRIMARY KEY AUTOINCREMENT, chef_id INTEGER,
      name TEXT NOT NULL, description TEXT, category TEXT,
      price REAL NOT NULL, image TEXT, available INTEGER DEFAULT 1
    );
    CREATE TABLE IF NOT EXISTS tokens(
      token TEXT PRIMARY KEY, user_id INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS orders(
      id INTEGER PRIMARY KEY AUTOINCREMENT, customer_id INTEGER,
      chef_id INTEGER, items TEXT, total REAL, address TEXT,
      status TEXT DEFAULT 'Placed', created_at TEXT DEFAULT CURRENT_TIMESTAMP
    );
    """)
    con.commit()
    con.close()

init_db()

class Register(BaseModel):
    name: str
    email: str
    phone: str
    password: str
    role: str
    qualification: Optional[str] = ""
    experience: Optional[str] = ""
    address: Optional[str] = ""
    bio: Optional[str] = ""

class Login(BaseModel):
    email: str
    password: str

class FoodIn(BaseModel):
    name: str
    description: str = ""
    category: str = "South Indian"
    price: float = Field(gt=0)
    image: str = ""

class OrderIn(BaseModel):
    chef_id: int
    items: List[dict]
    address: str

class StatusIn(BaseModel):
    status: str

def password_hash(password):
    return hashlib.pbkdf2_hmac("sha256", password.encode(), b"homechef_salt", 120000).hex()

def current_user(authorization: Optional[str] = Header(None)):
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(401, "Please login first")
    token = authorization.split(" ", 1)[1]
    con = db()
    row = con.execute("""SELECT users.* FROM users JOIN tokens
                         ON users.id=tokens.user_id WHERE tokens.token=?""", (token,)).fetchone()
    con.close()
    if not row:
        raise HTTPException(401, "Session expired. Please login again")
    return dict(row)

@app.get("/")
def home():
    return FileResponse("static/index.html")

@app.post("/api/register")
def register(data: Register):
    if data.role not in ("customer", "chef"):
        raise HTTPException(400, "Choose customer or homechef")
    con = db()
    try:
        cur = con.execute("INSERT INTO users(name,email,phone,password,role) VALUES(?,?,?,?,?)",
            (data.name, data.email.lower(), data.phone, password_hash(data.password), data.role))
        user_id = cur.lastrowid
        if data.role == "chef":
            con.execute("""INSERT INTO chefs(user_id,qualification,experience,address,bio)
                           VALUES(?,?,?,?,?)""",
                (user_id, data.qualification, data.experience, data.address, data.bio))
        con.commit()
        return {"message": "Account created successfully"}
    except sqlite3.IntegrityError:
        raise HTTPException(409, "This email is already registered")
    finally:
        con.close()

@app.post("/api/login")
def login(data: Login):
    con = db()
    user = con.execute("SELECT * FROM users WHERE email=?", (data.email.lower(),)).fetchone()
    if not user or user["password"] != password_hash(data.password):
        con.close()
        raise HTTPException(401, "Incorrect email or password")
    token = secrets.token_urlsafe(32)
    con.execute("INSERT INTO tokens(token,user_id) VALUES(?,?)", (token, user["id"]))
    con.commit()
    result = {"token": token, "user": {"id": user["id"], "name": user["name"], "role": user["role"]}}
    con.close()
    return result

@app.post("/api/logout")
def logout(user=Depends(current_user), authorization: str = Header(None)):
    token = authorization.split(" ", 1)[1]
    con = db()
    con.execute("DELETE FROM tokens WHERE token=?", (token,))
    con.commit()
    con.close()
    return {"message": "Logged out"}

@app.get("/api/me")
def me(user=Depends(current_user)):
    return {"id": user["id"], "name": user["name"], "email": user["email"],
            "phone": user["phone"], "role": user["role"]}

@app.get("/api/chef/me")
def my_chef_profile(user=Depends(current_user)):
    if user["role"] != "chef":
        raise HTTPException(403, "Only homechefs have a chef profile")
    con = db()
    row = con.execute("""SELECT c.id AS chef_id,u.name,u.phone,c.qualification,c.experience,
                         c.address,c.bio FROM chefs c JOIN users u ON c.user_id=u.id
                         WHERE c.user_id=?""", (user["id"],)).fetchone()
    con.close()
    if not row:
        raise HTTPException(404, "Chef profile not found")
    return dict(row)

@app.get("/api/chefs")
def chefs():
    con = db()
    rows = con.execute("""SELECT c.id AS chef_id,u.name,u.phone,c.qualification,
                          c.experience,c.address,c.bio
                          FROM chefs c JOIN users u ON c.user_id=u.id ORDER BY c.id DESC""").fetchall()
    result = []
    for r in rows:
        d = dict(r)
        d["food_count"] = con.execute("SELECT COUNT(*) FROM foods WHERE chef_id=? AND available=1",
                                      (r["chef_id"],)).fetchone()[0]
        result.append(d)
    con.close()
    return result

@app.get("/api/chefs/{chef_id}")
def chef_detail(chef_id: int):
    con = db()
    chef = con.execute("""SELECT c.id AS chef_id,u.name,u.phone,c.qualification,c.experience,
                          c.address,c.bio FROM chefs c JOIN users u ON c.user_id=u.id
                          WHERE c.id=?""", (chef_id,)).fetchone()
    if not chef:
        con.close()
        raise HTTPException(404, "HomeChef not found")
    foods = con.execute("SELECT * FROM foods WHERE chef_id=? AND available=1 ORDER BY id DESC",
                        (chef_id,)).fetchall()
    con.close()
    return {"chef": dict(chef), "foods": [dict(x) for x in foods]}

@app.get("/api/foods")
def all_foods():
    con = db()
    rows = con.execute("""SELECT f.*,u.name AS chef_name FROM foods f
                          JOIN chefs c ON f.chef_id=c.id JOIN users u ON c.user_id=u.id
                          WHERE f.available=1 ORDER BY f.id DESC""").fetchall()
    con.close()
    return [dict(x) for x in rows]

@app.post("/api/foods")
def add_food(data: FoodIn, user=Depends(current_user)):
    if user["role"] != "chef":
        raise HTTPException(403, "Only homechefs can add menu items")
    con = db()
    chef = con.execute("SELECT id FROM chefs WHERE user_id=?", (user["id"],)).fetchone()
    cur = con.execute("""INSERT INTO foods(chef_id,name,description,category,price,image)
                         VALUES(?,?,?,?,?,?)""",
        (chef["id"], data.name, data.description, data.category, data.price, data.image))
    con.commit()
    food_id = cur.lastrowid
    con.close()
    return {"message": "Menu item added", "id": food_id}

@app.delete("/api/foods/{food_id}")
def delete_food(food_id: int, user=Depends(current_user)):
    if user["role"] != "chef":
        raise HTTPException(403, "Only homechefs can manage menu items")
    con = db()
    chef = con.execute("SELECT id FROM chefs WHERE user_id=?", (user["id"],)).fetchone()
    cur = con.execute("DELETE FROM foods WHERE id=? AND chef_id=?", (food_id, chef["id"]))
    con.commit()
    con.close()
    if not cur.rowcount:
        raise HTTPException(404, "Menu item not found")
    return {"message": "Menu item removed"}

@app.post("/api/orders")
def place_order(data: OrderIn, user=Depends(current_user)):
    if user["role"] != "customer":
        raise HTTPException(403, "Only customers can place orders")
    if not data.items or not data.address.strip():
        raise HTTPException(400, "Add food and delivery address")
    con = db()
    clean, total = [], 0
    for item in data.items:
        food = con.execute("SELECT * FROM foods WHERE id=? AND chef_id=? AND available=1",
                           (int(item["food_id"]), data.chef_id)).fetchone()
        qty = int(item.get("quantity", 1))
        if not food or qty < 1 or qty > 50:
            con.close()
            raise HTTPException(400, "Invalid food item or quantity")
        clean.append({"food_id": food["id"], "name": food["name"], "price": food["price"], "quantity": qty})
        total += food["price"] * qty
    cur = con.execute("""INSERT INTO orders(customer_id,chef_id,items,total,address)
                         VALUES(?,?,?,?,?)""",
        (user["id"], data.chef_id, json.dumps(clean), total, data.address))
    con.commit()
    order_id = cur.lastrowid
    con.close()
    return {"message": "Order placed successfully", "order_id": order_id, "total": total}

@app.get("/api/orders")
def my_orders(user=Depends(current_user)):
    con = db()
    if user["role"] == "chef":
        chef = con.execute("SELECT id FROM chefs WHERE user_id=?", (user["id"],)).fetchone()
        rows = con.execute("""SELECT o.*,u.name AS customer_name,u.phone AS customer_phone
                              FROM orders o JOIN users u ON o.customer_id=u.id
                              WHERE o.chef_id=? ORDER BY o.id DESC""", (chef["id"],)).fetchall()
    else:
        rows = con.execute("""SELECT o.*,u.name AS chef_name FROM orders o
                              JOIN chefs c ON o.chef_id=c.id JOIN users u ON c.user_id=u.id
                              WHERE o.customer_id=? ORDER BY o.id DESC""", (user["id"],)).fetchall()
    result = []
    for row in rows:
        d = dict(row)
        d["items"] = json.loads(d["items"])
        result.append(d)
    con.close()
    return result

@app.patch("/api/orders/{order_id}")
def update_order(order_id: int, data: StatusIn, user=Depends(current_user)):
    if user["role"] != "chef" or data.status not in ("Accepted", "Preparing", "Ready", "Completed", "Cancelled"):
        raise HTTPException(400, "Invalid order status or permission")
    con = db()
    chef = con.execute("SELECT id FROM chefs WHERE user_id=?", (user["id"],)).fetchone()
    cur = con.execute("UPDATE orders SET status=? WHERE id=? AND chef_id=?",
                      (data.status, order_id, chef["id"]))
    con.commit()
    con.close()
    if not cur.rowcount:
        raise HTTPException(404, "Order not found")
    return {"message": "Order status updated"}

app.mount("/static", StaticFiles(directory="static"), name="static")
