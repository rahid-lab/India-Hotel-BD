import assert from "node:assert/strict";
import { isCloudinaryImageUrl } from "../src/lib/cloudinary-image-url";

const cloudName = "demo-cloud";
const publicId = "india-hotel-bd/profiles/user123/avatar";

assert.equal(
  isCloudinaryImageUrl(
    `https://res.cloudinary.com/${cloudName}/image/upload/v123/${publicId}.jpg`,
    cloudName,
    publicId,
  ),
  true,
);
assert.equal(
  isCloudinaryImageUrl(
    `https://res.cloudinary.com/${cloudName}/image/upload/v123/${publicId}.webp`,
    cloudName,
    publicId,
  ),
  true,
);
assert.equal(
  isCloudinaryImageUrl(
    `https://res.cloudinary.com/${cloudName}/image/upload/v123/${publicId}`,
    cloudName,
    publicId,
  ),
  true,
);
assert.equal(
  isCloudinaryImageUrl(
    `https://res.cloudinary.com/${cloudName}/image/upload/v123/india-hotel-bd/profiles/other-user/avatar.jpg`,
    cloudName,
    publicId,
  ),
  false,
);
assert.equal(
  isCloudinaryImageUrl(
    `https://example.com/${cloudName}/image/upload/v123/${publicId}.jpg`,
    cloudName,
    publicId,
  ),
  false,
);
assert.equal(
  isCloudinaryImageUrl(
    `https://res.cloudinary.com/${cloudName}/image/upload/v123/${publicId}.svg`,
    cloudName,
    publicId,
  ),
  false,
);
assert.equal(
  isCloudinaryImageUrl(
    `https://res.cloudinary.com/${cloudName}/image/upload/v123/${publicId}.jpg?redirect=example.com`,
    cloudName,
    publicId,
  ),
  false,
);

console.log("Cloudinary profile image URL validation tests passed.");
