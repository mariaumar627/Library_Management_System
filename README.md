# BookNest Library Management System

BookNest ek full-stack library management website hai. Is mein React/Vite frontend, Node.js/Express backend aur MongoDB database use hota hai.

## Features

- Dashboard par books, copies, members aur active loans ka live overview
- Books add, edit, search aur delete karna; per-copy qeemat PKR mein set karna
- Dashboard par tamam copies ki estimated catalog value; har book ka stock value = price per copy x total copies
- Library members register, edit, aur delete karna
- Books issue aur return karna, due dates aur overdue loans dekhna
- Dashboard par overdue aur aglay 7 din mein due hone wali books ke alerts
- Category se book catalog filter karna aur filtered books CSV mein export karna
- Single-admin login, sign out, aur email-based password reset
- MongoDB mein data save karna; server restart ke baad bhi data rehta hai

## Kya install karna hai

1. **Node.js 20.19 ya newer** install karein. Is project ka Vite is version ki requirement rakhta hai. Node.js install karne ke baad VS Code dobara khol kar terminal mein check karein:

   ```powershell
   node --version
   npm.cmd --version
   ```

   Windows PowerShell mein agar `npm` execution-policy error de to `npm` ki jagah `npm.cmd` use karein.

2. **MongoDB** ke liye in mein se ek option choose karein:
   - Apne computer par MongoDB Community Server install karein. MongoDB Compass optional hai, data ko GUI mein dekhne ke liye.
   - Ya MongoDB Atlas par free cloud database/cluster banayein. Atlas ke liye computer par MongoDB install karna zaroori nahi.

## Backend aur database connect karna

### Option A: Local MongoDB

1. MongoDB Community Server install karein aur MongoDB service chalti hui confirm karein. PowerShell mein:

   ```powershell
   Get-Service MongoDB
   ```

   Agar service `Stopped` ho, Administrator PowerShell khol kar chalayein:

   ```powershell
   Start-Service MongoDB
   ```

2. VS Code terminal mein backend folder khol kar `.env` banayein **sirf agar pehle se nahi hai**:

   ```powershell
   cd "C:\Users\Dell\OneDrive\Desktop\Library_Management_System\backend"
   if (-not (Test-Path .env)) { Copy-Item .env.example .env }
   notepad .env
   ```

3. `.env` mein local connection settings yeh hon:

   ```env
   MONGODB_URI=mongodb://127.0.0.1:27017/booknest
   PORT=5000
   CLIENT_URL=http://localhost:5173
   ```

   File save karke Notepad band karein. `backend/.env` local/private configuration hai; apna database password ya connection string kisi ke saath share na karein.

4. Backend start karein:

   ```powershell
   npm.cmd install
   npm.cmd run dev
   ```

   Is terminal ko khula rehne dein. API `http://localhost:5000` par chalegi.

### Option B: MongoDB Atlas

1. MongoDB Atlas mein account bana kar free cluster create karein.
2. Atlas mein **Database Access** se database user/password banayein, aur **Network Access** mein apne IP address ko allow karein.
3. Cluster ke **Connect** option se Node.js connection string copy karein.
4. Backend ke `backend/.env` file mein `MONGODB_URI` ko Atlas string se replace karein. Database name ke liye URI mein `/booknest` rakhein, misal:

   ```env
   MONGODB_URI=mongodb+srv://<db-user>:<db-password>@<cluster-host>/booknest?retryWrites=true&w=majority
   PORT=5000
   CLIENT_URL=http://localhost:5173
   ```

   `<db-user>`, `<db-password>` aur `<cluster-host>` ko apni Atlas details se replace karein. Agar password mein `@`, `#`, `/` jaise special characters hon, to password ko URL-encode karein. `.env` save karke backend terminal mein `npm.cmd run dev` chalayein.

## Frontend start karna

Backend chalne dein. **Doosra** VS Code terminal khol kar:

```powershell
cd "C:\Users\Dell\OneDrive\Desktop\Library_Management_System\frontend"
npm.cmd install
npm.cmd run dev
```

Terminal mein dikhaya gaya Vite URL kholein, aam tor par `http://localhost:5173`.

Frontend API ko `http://localhost:5000/api` par call karta hai. Agar API kisi aur URL/port par ho to `frontend/.env` banayein (example `frontend/.env.example` mein hai), `VITE_API_URL` set karein, aur Vite server restart karein.

Pehli dafa website kholne par **Create your admin account** form aayega. Apna email aur kam az kam 8 characters ka password set karein. Yeh one-time setup hai; baad mein isi email/password se sign in karein. Password database mein hash ho kar save hota hai.

**Forgot password** email bhejne ke liye SMTP settings chahiye. `backend/.env.example` ke `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, aur optional `MAIL_FROM` ko apne email provider ki settings se `backend/.env` mein configure karein. Local development mein SMTP set na ho to reset link Forgot Password screen par dikhaya jata hai (aur backend terminal mein bhi print hota hai); `NODE_ENV=production` mein SMTP configure na ho to app error dikhati hai. Password reset link 30 minute mein expire hota hai.

## Admin sessions aur secrets

- First-time admin account website ke setup form se create hota hai; doosra admin account public form se nahi ban sakta.
- Session `HttpOnly` cookie mein hota hai aur protected book/member/loan/dashboard API routes sign-in ke baghair access nahi hote.
- Local development mein `JWT_SECRET` missing ho to random key generate hoti hai; backend restart par dobara sign in karna padega. Deployment ke liye stable random `JWT_SECRET` ko `backend/.env` mein set karein. PowerShell se key banane ke liye:

  ```powershell
  node -e "console.log(require('node:crypto').randomBytes(64).toString('hex'))"
  ```

- SMTP aur JWT secrets ko frontend files mein na rakhein aur `backend/.env` share na karein.

## Connection check aur tests

- Browser mein `http://localhost:5000/api/health` kholne par `{"status":"ok","database":"connected"}` aana chahiye.
- Agar `database` disconnected ho ya frontend API error dikhaye, check karein MongoDB chal raha hai, `backend/.env` ka `MONGODB_URI` sahi hai, aur backend terminal mein startup error nahi hai.
- Backend tests: `cd backend` ke baad `npm.cmd test`
- Frontend production build: `cd frontend` ke baad `npm.cmd run build`
- Frontend lint: `cd frontend` ke baad `npm.cmd run lint`

## Naye features ko test karna

1. Dashboard par **Overdue books** aur **Due soon** cards dekhein. Due soon mein aaj se aglay 7 din tak ki active loans aati hain; overdue count aur examples MongoDB ke active loans se calculate hote hain.
2. **Books** page par **All categories** dropdown se category choose karein. Search ke saath category filter bhi apply hota hai.
3. Book add ya edit karte waqt **Price per copy (PKR)** enter karein. Book card par unit price aur tamam copies ki stock value nazar aayegi; Dashboard ka **Catalog value** tamam books ki total copies ke price ka jama hai.
4. Filtered results save karne ke liye **Export CSV** dabayein; `booknest-books.csv` download hogi. Sirf currently visible/filtered books export hoti hain, saath per-copy price aur stock value bhi hoti hai.
5. Due-soon alert test karne ke liye ek available book issue karein aur kal ki due date select karein. Dashboard refresh karke Due soon card dekhein. Loan ko **Issue & return** page se return karne par woh active alert se hat jati hai.
6. **Members** par naya member add karke edit/delete karein. Loan history rakhne wale member ko delete nahi kiya ja sakta, taake purane records ka link na tootay.
7. **Issue & return** par member aur book select karke loan banayein; wapas aane par **Return** dabayein. History page par returned aur active loans dono check karein.

## Backend kaam kaise karta hai

Frontend `frontend/src/api.js` ke zariye HTTP requests backend ko bhejta hai. Express API input validate karke Mongoose models (`Book`, `Member`, `Loan`) ke zariye MongoDB mein data read/write karti hai. Local database `booknest` pehli successful connection par create ho jata hai.

`/api/health` aur initial authentication routes ke ilawa, books/members/loans/dashboard routes ke liye administrator sign-in zaroori hai.

| Method | Route | Kaam |
| --- | --- | --- |
| GET | `/api/health` | API aur database connection status |
| GET | `/api/auth/setup-status` | Batata hai initial admin setup baqi hai ya nahi |
| POST | `/api/auth/setup` | One-time administrator account create karta hai |
| POST | `/api/auth/login` | Administrator sign in |
| GET | `/api/auth/me` | Current session check |
| POST | `/api/auth/logout` | Administrator sign out |
| POST | `/api/auth/forgot-password` | Password reset link email karta hai |
| POST | `/api/auth/reset-password` | Reset token ke saath naya password save karta hai |
| GET | `/api/dashboard` | Dashboard totals aur recent activity |
| GET, POST | `/api/books` | Books list/search aur nayi book |
| PUT, DELETE | `/api/books/:id` | Book update ya delete |
| GET, POST | `/api/members` | Members list aur registration |
| PUT, DELETE | `/api/members/:id` | Member update ya delete (loan history wale members delete nahi hote) |
| GET, POST | `/api/loans` | Loan history aur book issue |
| PATCH | `/api/loans/:id/return` | Book return record |
