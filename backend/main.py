from fastapi import FastAPI

app = FastAPI(
    title="Finanzas Personales API",
    version="0.1.0"
)

@app.get("/")
def root():
    return {
        "message": "API funcionando correctamente",
        "status": "ok"
    }