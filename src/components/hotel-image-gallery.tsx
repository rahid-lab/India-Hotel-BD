"use client";

import { useState } from "react";
import Image from "next/image";
import { HOTEL_IMAGE_PLACEHOLDER, shouldUnoptimizeImage } from "@/lib/hotel-images";

export function HotelImageGallery({
  images,
  hotelName,
}: {
  images: string[];
  hotelName: string;
}) {
  const galleryImages = images.length > 0 ? images : [HOTEL_IMAGE_PLACEHOLDER];
  const [selectedIndex, setSelectedIndex] = useState(0);
  const selectedImage = galleryImages[selectedIndex] || HOTEL_IMAGE_PLACEHOLDER;

  return (
    <div className="container hotel-gallery">
      <div className="hotel-gallery-hero">
        <Image
          src={selectedImage}
          alt={`${hotelName} ছবি ${selectedIndex + 1}`}
          fill
          priority
          sizes="(max-width: 760px) 100vw, 1160px"
          unoptimized={shouldUnoptimizeImage(selectedImage)}
          style={{ objectFit: "cover" }}
        />
      </div>
      {galleryImages.length > 1 && (
        <div className="hotel-gallery-thumbnails" aria-label={`${hotelName} ছবির গ্যালারি`}>
          {galleryImages.map((image, index) => (
            <button
              className="hotel-gallery-thumbnail"
              type="button"
              key={`${image}-${index}`}
              aria-label={`ছবি ${index + 1} দেখুন`}
              aria-pressed={selectedIndex === index}
              onClick={() => setSelectedIndex(index)}
            >
              <Image
                src={image}
                alt=""
                fill
                sizes="120px"
                unoptimized={shouldUnoptimizeImage(image)}
                style={{ objectFit: "cover" }}
              />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
