from fastapi import FastAPI
from sqlalchemy import text

from fastapi.middleware.cors import CORSMiddleware
from app.core.database.connection import engine
from app.shop.shop_routes import router as  shop_router
from app.entreprise.entreprise_routes import router as entreprise_router
from app.users.users_routes import router as users_router
from app.auth.auth_router import router as auths_router
from app.users.user_shop_route import router as users_shop_router

from app.categories.category_routes import router as category_router
from app.products.product_routes import router as products_router
app = FastAPI(title="backend Engineering project")


app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173"],
    allow_methods=["*"],
    allow_headers=["*"]
)

@app.get("/heal")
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