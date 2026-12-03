from flask import Flask, jsonify, render_template
from app.config import Config
from app.extensions import db, jwt, cors


SQLITE_FALLBACK = "sqlite:///stayhappy.db"


def resolve_database_uri(uri):
    """Return a working database URI.

    Uses DATABASE_URL when it is reachable. If the hosted database is gone
    (e.g. a free-tier database expired), fall back to local SQLite so the app
    still starts instead of crashing on boot.
    """
    if not uri or uri.startswith("sqlite"):
        return uri or SQLITE_FALLBACK
    if uri.startswith("postgres://"):  # old-style URLs some hosts still give out
        uri = uri.replace("postgres://", "postgresql://", 1)
    try:
        from sqlalchemy import create_engine, text

        connect_args = {"connect_timeout": 5} if uri.startswith("postgresql") else {}
        engine = create_engine(uri, connect_args=connect_args)
        with engine.connect() as conn:
            conn.execute(text("SELECT 1"))
        engine.dispose()
        return uri
    except Exception as e:  # noqa: BLE001
        print(f"[db] DATABASE_URL unreachable ({type(e).__name__}); falling back to SQLite", flush=True)
        return SQLITE_FALLBACK


def create_app(config_class=Config):
    app = Flask(__name__)
    app.config.from_object(config_class)
    app.config["SQLALCHEMY_DATABASE_URI"] = resolve_database_uri(app.config.get("SQLALCHEMY_DATABASE_URI"))

    db.init_app(app)
    jwt.init_app(app)
    cors.init_app(app)

    from app.routes.auth import auth_bp
    from app.routes.journal import journal_bp
    from app.routes.mood import mood_bp
    from app.routes.chat import chat_bp

    app.register_blueprint(auth_bp)
    app.register_blueprint(journal_bp)
    app.register_blueprint(mood_bp)
    app.register_blueprint(chat_bp)

    @app.route("/")
    def index():
        return render_template("index.html")

    @app.route("/api/health")
    def health():
        return jsonify({"status": "ok"}), 200

    with app.app_context():
        db.create_all()

    return app