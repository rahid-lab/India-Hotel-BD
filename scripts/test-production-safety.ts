import assert from "node:assert/strict";

async function main() {
  const originalNodeEnv = process.env.NODE_ENV;
  Reflect.set(process.env, "NODE_ENV", "production");

  try {
    const { ensureSeeded } = await import("../src/lib/hotels");
    await ensureSeeded();

    const { POST } = await import("../src/app/api/bookings/route");
    const response = await POST(
      new Request("http://localhost/api/bookings", { method: "POST" }),
    );

    assert.equal(response.status, 503);
    assert.match(
      (await response.json()).error,
      /ম্যানুয়াল পেমেন্ট চালু করতে গ্রহণ নম্বর ও মুদ্রার বিনিময় হার/,
    );

    const { GET: searchHotels } = await import("../src/app/api/hotels/route");
    const invalidFilterResponse = await searchHotels(
      new Request("http://localhost/api/hotels?stars=not-a-number"),
    );
    assert.equal(invalidFilterResponse.status, 400);

    const incompleteDatesResponse = await searchHotels(
      new Request("http://localhost/api/hotels?checkIn=2027-01-01"),
    );
    assert.equal(incompleteDatesResponse.status, 400);
    console.log("Production demo-service safety checks passed.");
  } finally {
    if (originalNodeEnv === undefined) Reflect.deleteProperty(process.env, "NODE_ENV");
    else Reflect.set(process.env, "NODE_ENV", originalNodeEnv);
  }
}

void main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
