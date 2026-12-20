import { AdminShell } from "@/components/admin-shell";

export default function AdminSettingsPage() {
  const twilioConfigured = Boolean(
    process.env.TWILIO_ACCOUNT_SID &&
      process.env.TWILIO_AUTH_TOKEN &&
      process.env.TWILIO_VERIFY_SERVICE_SID,
  );
  const exchangeRateConfigured = Boolean(process.env.EXCHANGERATE_API_KEY);
  const supabaseAuthConfigured = Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL &&
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
  );
  const databaseUrl = process.env.DATABASE_URL?.trim();
  const supabaseDatabaseConfigured = Boolean(
    databaseUrl?.startsWith("postgresql://") &&
      !databaseUrl.includes("YOUR_DB_PASSWORD") &&
      !databaseUrl.includes("<DB_PASSWORD>"),
  );

  return (
    <AdminShell>
      <div className="admin-title">
        <div><h1>সেটিংস</h1><p>সেবাগুলোর সংযোগের বর্তমান অবস্থা।</p></div>
      </div>
      <div className="admin-card">
        <h2 style={{ marginTop: 0 }}>সেবা সংযোগের অবস্থা</h2>
        <div className="table-wrap">
          <table className="booking-table">
            <thead><tr><th>সেবা</th><th>অবস্থা</th><th>বিবরণ</th></tr></thead>
            <tbody>
              <tr><td>হোটেলের তালিকা</td><td><span className="status-pill pending">সংযুক্ত নয়</span></td><td>Expedia Rapid-এর প্রবেশাধিকার নেই। বর্তমান সরাসরি খোঁজে মূল্যতথ্য দেখা যায়, তবে বুকিং নিশ্চিত হয় না।</td></tr>
              <tr><td>OTP / SMS</td><td><span className={`status-pill${twilioConfigured ? "" : " pending"}`}>{twilioConfigured ? "তথ্য পাওয়া গেছে" : "সংযুক্ত নয়"}</span></td><td>Twilio Verify যুক্ত আছে; চালুর আগে +880 নম্বরে বার্তা পৌঁছায় কি না পরীক্ষা করুন।</td></tr>
              <tr><td>গ্রাহক প্রবেশ</td><td><span className={`status-pill${supabaseAuthConfigured ? "" : " pending"}`}>{supabaseAuthConfigured ? "Supabase Auth" : "সেটআপ অসম্পূর্ণ"}</span></td><td>Google OAuth চালাতে Supabase Auth-এ Google সংযোগ চালু করে ক্লায়েন্টের তথ্য ও redirect URL সেট করুন।</td></tr>
              <tr><td>পেমেন্ট ব্যবস্থা</td><td><span className="status-pill pending">সংযুক্ত নয়</span></td><td>SSLCOMMERZ-এর পরীক্ষামূলক তথ্য, callback যাচাই ও পূর্ণাঙ্গ পরীক্ষা দরকার; বাস্তব বুকিং বন্ধ।</td></tr>
              <tr><td>মুদ্রা বিনিময় হার</td><td><span className={`status-pill${exchangeRateConfigured ? "" : " pending"}`}>{exchangeRateConfigured ? "সক্রিয়" : "সংযুক্ত নয়"}</span></td><td>ExchangeRate-API থেকে INR-ভিত্তিক BDT ও USD হার নেওয়া হয়; key {exchangeRateConfigured ? "পাওয়া গেছে" : "সেট করা নেই"}।</td></tr>
              <tr><td>ডেটাবেস</td><td><span className={`status-pill${supabaseDatabaseConfigured ? "" : " pending"}`}>{supabaseDatabaseConfigured ? "Supabase PostgreSQL" : "ডেটাবেস পাসওয়ার্ড দরকার"}</span></td><td>{supabaseDatabaseConfigured ? "Prisma PostgreSQL সংযোগ সেট করা আছে।" : "DATABASE_URL ও DIRECT_URL-এ Supabase ডেটাবেস পাসওয়ার্ড সেট করুন।"}</td></tr>
            </tbody>
          </table>
        </div>
        <div className="demo-note" style={{ marginTop: 18 }}>ফোনের OTP শুধু নম্বরটির নিয়ন্ত্রণ যাচাই করে; অ্যাকাউন্টের জন্য পাসপোর্ট যাচাই লাগে না। Google OAuth চালুর আগে Supabase ও Google Cloud-এ সংযোগ ও redirect URL-এর সেটিং সম্পন্ন করুন। কোনো গোপন তথ্য কোড বা কথোপকথনে দেবেন না; সার্ভারের সুরক্ষিত পরিবেশে রাখুন।</div>
      </div>
    </AdminShell>
  );
}
