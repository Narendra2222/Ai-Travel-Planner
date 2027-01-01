import { createContext, useCallback, useContext, useState } from 'react';
import PlaceGalleryModal from '../components/PlaceGalleryModal';

const PlaceGalleryContext = createContext({
  openGallery: () => {},
  closeGallery: () => {},
});

export function PlaceGalleryProvider({ children }) {
  const [target, setTarget] = useState(null);

  const openGallery = useCallback((place) => {
    if (!place?.name) return;
    setTarget({
      name: String(place.name).trim(),
      country: String(place.country || '').trim(),
      state: String(place.state || '').trim(),
      initialUrl: place.initialUrl || null,
      mapsUrl: place.mapsUrl || null,
      key: Date.now(),
    });
  }, []);

  const closeGallery = useCallback(() => {
    setTarget(null);
  }, []);

  return (
    <PlaceGalleryContext.Provider value={{ openGallery, closeGallery }}>
      {children}
      {target && (
        <PlaceGalleryModal
          key={target.key}
          open={true}
          place={target}
          onClose={closeGallery}
        />
      )}
    </PlaceGalleryContext.Provider>
  );
}

export function usePlaceGallery() {
  return useContext(PlaceGalleryContext);
}
