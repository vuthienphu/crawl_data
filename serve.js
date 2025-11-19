const axios = require("axios");
const fs = require("fs");
const { MongoClient } = require("mongodb");

// ======================
// 1. KẾT NỐI MONGODB
// ======================
const uri = "mongodb://localhost:27017";
const client = new MongoClient(uri);

let collection;

async function connectDB() {
  await client.connect();
  const db = client.db("crawl_db");
  collection = db.collection("config");
  console.log("MongoDB connected!");

  // Tạo UNIQUE INDEX để không bao giờ trùng dữ liệu
  await collection.createIndex({ id: 1 }, { unique: true });
  console.log("Unique index created (id)");
}

// ======================
// 2. TẢI COOKIE VÀ TẠO INSTANCE AXIOS
// ======================
const instance = axios.create({
   headers: {
    "accept": "application/json, text/javascript, */*; q=0.01",
    "accept-language": "vi,en-US;q=0.9,en;q=0.8",
    "cookie": "carrotquest_device_guid=dc178b9c-30ef-4b0d-a53e-70f26a0a5010; carrotquest_uid=2106105261218335187; carrotquest_auth_token=user.2106105261218335187.41179-a489318824c7d0e0a95c28b745.c6368d55f11d4689f6cf73012c2c209442fb59655f86427a; __stripe_mid=fe836ee2-ae90-45da-930a-0d3428c6e84eafbf5e; cf_clearance=Qmno4hwZii9yImvnFTuAqnBqB4sryJhWN.SF9OWkl9g-1763384206-1.2.1.1-Y7.8Ud6aR_zJj407pfFEENe96kvbdxbSa28m4m_qqE5E3IpPP5h7CCdi9BCdYNud7IqoeVrygXZTK9t6XrWO7Zp0IQBXilcA2CXDQNfqCsHP0e247GyB_Gqq40brNnWNnmt6oDzIn2s788rvdOe.sNwE1bqNZ4I0XVLzi7pU69_aENny54oDhji6nuAr7P0IQ_7LRyyr7bpfvZnI5q8JMvhYiKFUIVaLvEi5q_uZMTo; carrotquest_realtime_services_transport=wss; carrotquest_jwt_access=eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJqdHQiOiJhY2Nlc3MiLCJleHAiOjE3NjM1NDAyMzksImlhdCI6MTc2MzUzNjYzOSwianRpIjoiZjMyNzE1ODc1YTNiNDVmYzk2MmJhMDQyZTRiYzVmNTciLCJhY3QiOiJ3ZWJfdXNlciIsInJvbGVzIjpbInVzZXIuJGFwcF9pZDo0MTE3OS4kdXNlcl9pZDoyMTA2MTA1MjYxMjE4MzM1MTg3Il0sImFwcF9pZCI6NDExNzksInVzZXJfaWQiOjIxMDYxMDUyNjEyMTgzMzUxODd9.lqjsNgYkrXJaEhq12NjR5h_DI5cGQC4ExaokXZQXUkc; __stripe_sid=f9f93324-0c60-47a2-b4f8-19e45c9ba222041714; advanced-frontend=jr5cseetv2kdap27estmqjbarl; _csrf-frontend=33f603ce14874ae090906fbf7d631f766a5276f7a2e213d9b570e56ef2a52da6a%3A2%3A%7Bi%3A0%3Bs%3A14%3A%22_csrf-frontend%22%3Bi%3A1%3Bs%3A32%3A%22l6NkIz8aJ0r7PSonqGfh1uX7E--CL9d0%22%3B%7D; carrotquest_session=e1xmzhqixnhey0kie8keuawptidnjubj; carrotquest_session_started=1",
    "referer": "https://app.undetectable.io/configs/store",
    "user-agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/142.0.0.0 Safari/537.36",
    "x-requested-with": "XMLHttpRequest",
  }
});

// ======================
// 3. CRAWL 1 PAGE
// ======================
async function crawlPage(start, length = 100) {
  const url = `https://app.undetectable.io/configs/store-json?draw=1&start=${start}&length=${length}`;
  console.log("Fetching:", url);

  const res = await instance.get(url);
  return res.data;
}

// ======================
// 4. ĐỌC TIẾN ĐỘ TỪ FILE
// ======================
function loadProgress() {
  if (!fs.existsSync("progress.txt")) return 0;
  return Number(fs.readFileSync("progress.txt"));
}

// ======================
// 5. LƯU TIẾN ĐỘ
// ======================
function saveProgress(value) {
  fs.writeFileSync("progress.txt", String(value));
}

// ======================
// 6. CHẠY TOÀN BỘ CRAWLER
// ======================
(async () => {
  await connectDB();

  const total = 1_090_734;
  const pageSize = 100;

  let start = loadProgress();
  console.log(`Resume from start=${start}`);

  for (; start < total; start += pageSize) {
    try {
      const json = await crawlPage(start, pageSize);

      console.log(`Page returned: ${json.data.length}`);
      console.log(`Fetched ${json.data.length} records from start=${start}`);

      if (json.data.length === 0) {
        console.log("No data returned → Possibly expired cookie!");
        break;
      }

      // INSERT KHÔNG BAO GIỜ TRÙNG NHỜ UNIQUE INDEX
      await collection.insertMany(json.data, { ordered: false });
      console.log(`✓ Inserted ${json.data.length} items`);

      // LƯU TIẾN ĐỘ
      saveProgress(start + pageSize);

      // Nghỉ 1 giây để tránh bị chặn
      await new Promise(r => setTimeout(r, 1000));

    } catch (err) {
      console.error("Error:", err.message);

      // Quay lại page hiện tại để crawl lại
      start -= pageSize;

      // Nghỉ 5 giây trước khi thử lại
      await new Promise(r => setTimeout(r, 5000));
    }
  }

  console.log("DONE!");
  await client.close();
})();
