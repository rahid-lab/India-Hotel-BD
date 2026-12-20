import { getDistricts, getStates } from "../src/lib/location-service";
import { prisma } from "../src/lib/prisma";

async function seedLocations() {
  const states = getStates();

  for (const state of states) {
    const savedState = await prisma.state.upsert({
      where: { code: state.code },
      update: { name: state.name },
      create: state,
    });

    for (const district of getDistricts(state.code)) {
      await prisma.district.upsert({
        where: { code: district.code },
        update: { name: district.name, stateId: savedState.id },
        create: {
          name: district.name,
          code: district.code,
          stateId: savedState.id,
        },
      });
    }
  }

  console.log(`Seeded ${states.length} states and their districts.`);
}

seedLocations()
  .catch((error: unknown) => {
    console.error("Failed to seed locations:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });