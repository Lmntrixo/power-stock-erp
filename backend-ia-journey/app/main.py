from dotenv import load_dotenv
load_dotenv()

from fastapi import FastAPI
from sqlalchemy import text
from fastapi.staticfiles import StaticFiles

from fastapi.middleware.cors import CORSMiddleware
from app.core.database.connection import engine
from app.shop.shop_routes import router as  shop_router
from app.entreprise.entreprise_routes import router as entreprise_router
from app.users.users_routes import router as users_router
from app.auth.auth_router import router as auths_router
from app.users.user_shop_route import router as users_shop_router

from app.categories.category_routes import router as category_router
from app.products.product_routes import router as products_router
from app.suppliers.supplier_routes import router as suppliers_router
from app.customers.customer_routes import router as customers_router
from app.stock_movements.stock_movement_routes import router as stock_movement_router
from app.purchase.purchase_routes import router as purchase_router
from app.sales.sales_routes import router as sales_router
from app.sales.dashboard_routes import router as dashboard_router
from app.sales.public_routes import router as public_router

from app.expenses.expense_routes import router as expense_router
from app.cash.cash_routes import router as cash_router
from app.quote.routes import router as quote_router
from app.audit.audit_routes import router as audit_router
import os
# Force l'import des modèles sync pour que Alembic les découvre
from app.sync import models as _sync_models  # noqa: F401

#Config SENTRY
import os
import sentry_sdk

SENTRY_DSN = os.getenv("SENTRY_DSN")
if SENTRY_DSN:
    sentry_sdk.init(
        dsn=SENTRY_DSN,
        environment=os.getenv("ENVIRONMENT", "production"),
        traces_sample_rate=0.1,
        
    )

app = FastAPI(title="backend Engineering project")
app.mount("/static", StaticFiles(directory="app/static"), name="static")
# Créer le dossier si absent (en cas de fresh install en Docker)
os.makedirs("app/static/logos", exist_ok=True)

# CORRIGE : origines CORS configurables via CORS_ORIGINS (fallback sur localhost:5173)
cors_origins = [
    origin.strip()
    for origin in os.getenv("CORS_ORIGINS", "http://localhost:5173").split(",")
    if origin.strip()
]

app.add_middleware(
    CORSMiddleware,
    allow_origins=cors_origins,
    allow_methods=["*"],
    allow_headers=["*"]
)

@app.get("/health")
def health_check():
    try:
        with engine.connect() as connection:
            connection.execute(text("SELECT 1"))
            return {
                "status":"healthy",
                "database": "connected"
            }
    except Exception:
        return {
            "status":"unhealthy",
            "database":"disconnected"
        }

app.include_router(shop_router)
app.include_router(entreprise_router)
app.include_router(users_router)
app.include_router(auths_router)
app.include_router(users_shop_router)
app.include_router(category_router)
app.include_router(products_router)
app.include_router(suppliers_router)
app.include_router(customers_router)
app.include_router(stock_movement_router)
app.include_router(purchase_router)
app.include_router(sales_router)
app.include_router(dashboard_router)
app.include_router(quote_router)
app.include_router(expense_router)
app.include_router(cash_router)
app.include_router(public_router)
app.include_router(audit_router)