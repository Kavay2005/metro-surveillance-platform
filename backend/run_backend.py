import sys
import uvicorn

if __name__ == "__main__":
    port = 8000
    host = "0.0.0.0"
    print(f"Starting Metro Safety Backend on http://{host}:{port}")
    uvicorn.run("main:app", host=host, port=port, reload=True)
