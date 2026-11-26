# The Social Media

A full-stack social network with React, Express, MongoDB, JWT authentication, image posts, and real-time messaging.

## Start locally

1. Start MongoDB locally, or set a MongoDB connection string in `server/.env`.
2. Copy `server/.env.example` to `server/.env` and set `MONGODB_URI` and a long, private `JWT_SECRET`.
3. Run `npm install`, `npm install --prefix client`, and `npm install --prefix server`.
4. Run `npm run dev` once from the project root.

The web app runs at `http://localhost:5173`; the API runs at `http://localhost:5000`.

In local development, uploaded post images are stored in `server/uploads`. Cloudinary is optional locally. Configure the Cloudinary values for production image storage. If either port is already in use, stop the previous development process before starting a new one.

## Deploy with MongoDB Atlas, Render, and Netlify

The repository includes `render.yaml` for the API and `netlify.toml` for the website. Both services should deploy from the same Git repository. Keep `server/.env` and all passwords out of Git.

1. Create a MongoDB Atlas database user and obtain the application connection string. Add the Render service's outbound IP addresses to the Atlas network access list. Use the database user's credentials in the connection string.
2. Create a Cloudinary account for post photos. The API requires Cloudinary in production; local upload folders are not durable hosting storage.
3. Push this repository to a Git provider. In Render, create a Blueprint from the repository's `render.yaml`. Enter `MONGODB_URI`, the eventual Netlify HTTPS site origin as `CLIENT_URL` (for example, `https://your-site.netlify.app`), and the three `CLOUDINARY_*` values in Render's environment settings. Render generates `JWT_SECRET`. The API health endpoint is `/api/health`.
4. In Netlify, import the same repository. The root `netlify.toml` supplies the build command, publish directory, and page refresh routing. Set the Netlify build environment variable `VITE_API_URL` to the Render HTTPS API URL **with `/api` at the end** (for example, `https://your-api.onrender.com/api`). Deploy or redeploy after setting it.
5. Once Netlify gives you its final site URL, make sure Render's `CLIENT_URL` exactly matches that origin. If you later add a custom domain, add its origin to `CLIENT_URL` too, separated by a comma. Redeploy the API after changing that setting.

Check `/api/health` on Render, then try signing up, making a public and a private photo post, opening a post link in a new tab, and sending a message from the Netlify site. Do not put `MONGODB_URI`, `JWT_SECRET`, or Cloudinary secrets into `netlify.toml` or any `VITE_` variable: Vite embeds those values into the public website bundle.
