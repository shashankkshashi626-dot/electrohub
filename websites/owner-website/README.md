# Ohmnest: owner website

For the website owner: orders, payments, products, sellers and the look of the shop.

Address on this computer: http://admin.localhost:3002

## Run it

The three websites share one database, which belongs to the main Ohmnest project two folders up. Start all three, with the database, from the main project:

```
npm run websites
```

To run only this website, start the main project first (`npm run local`). Then, in this folder:

```
npm run dev
```

## Move it somewhere else

Run `npm install` in this folder once. Check the addresses, the database and `UPLOAD_DIR` in `.env`. All three websites need the same database, the same `APP_ENCRYPTION_KEY` and the same file storage.

`.env` holds private keys. Do not share it or upload it.

## Change it

The main project is the original. Change the code there and run `npm run websites:save` to update these folders. It stops before replacing a file that was changed here.
