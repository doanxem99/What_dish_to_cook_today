# What dish to cook today?

You have food at home and no idea what to make. This site asks what is in your kitchen, then
ranks real dishes by how much of what you already have they use.

No account needed to look. Sign in to save dishes, comment, vote and keep a cookbook.

![The home page: pick ingredients, see the dish of the day and browse by cuisine](docs/images/home.png)

[Watch the walkthrough](docs/demos/what-dish-demo.mp4) (5 minutes, no sound): pick ingredients,
rank the board, open a recipe, and ask the assistant.

## What you can do

- **Cook from what you have.** Pick ingredients, press Find dishes, and see what you can cook now, what is missing, and how close each dish is.
- **Narrow the board.** Filter by cuisine, cooking time, what you can cook right now, how many ingredients are missing, or dishes with a photo. Filtered links are shareable.
- **Browse by cuisine.** Vietnamese, Chinese, Thai, Korean and Japanese, each with a sample of dishes.
- **Read a real recipe.** Steps, amounts, servings and nutrition per dish, with the ingredients grouped so you can shop the gaps.
- **Keep a cookbook.** Save dishes, mark what you cooked, and find both on your profile.
- **Vote and comment.** The best-rated version of a dish rises to the top; comments stay attached to it.
- **Ask the assistant.** "What can I cook with chicken and rice?" gives answers grounded in the catalog, with links to real dishes.
- **English and Vietnamese.** Interface and catalog are bilingual; dish names appear in the language you choose.

## How it works

1. Type or tap the ingredients you have.
2. The board ranks every dish by how many of its ingredients you already have.
3. Open a dish for the full recipe, then cook it.

## Run it yourself

Requires Docker.

```bash
cp .env.example .env        # set a real JWT_SECRET
docker compose up -d --build
```

Open `http://localhost:3000`. Create the first account, put its username in `ADMIN_USERNAME`, and
restart the server once to make it an administrator.

Without Docker, one command starts an in-memory copy with the seeded catalog:

```bash
cd server
npm install
node scripts/dev-demo.mjs        # http://localhost:3000, sign in demo / demo1234
```

## The assistant

Off by default. Set `AI_ENABLED=true` and a provider key to show the Ask panel; answers stream,
cite only dishes and ingredients the server returned, and are capped per account per day. Full
setup, costs and data controls are in the [operator guide](docs/ADMIN.md).

## Project layout

| Folder | What it is |
|---|---|
| `server/` | API, static host and background jobs |
| `web_ui/` | Vue client served at `/` |
| `flutter_web_dev/` | Flutter client served at `/flutter` |
| `catalog/` | Canonical dish, ingredient, nutrition and image data |

## Learn more

- [Operator and developer guide](docs/ADMIN.md) — admin area, environment, backups, demo data, offline tools, local development
- [docs/API.md](docs/API.md) — every endpoint
- [docs/DATA_MODEL.md](docs/DATA_MODEL.md) — collections and seeding
- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) — components and request flow
- [CONTRIBUTING.md](CONTRIBUTING.md) — build, test and commit
- [PRODUCT.md](PRODUCT.md) — why the product exists
- [docs/KNOWN_ISSUES.md](docs/KNOWN_ISSUES.md) — what is unfinished

## License

MIT. See [LICENSE](LICENSE).
