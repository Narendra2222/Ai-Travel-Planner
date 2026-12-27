-- =====================================================================
-- Smart Travel Planner (VoyageAI) - Idempotent Catalog Seed Data
-- Run AFTER schema.sql. Safe to execute multiple times (INSERT IGNORE).
-- Note: No user passwords are hardcoded here. Create user/admin accounts
-- via the Spring Boot /api/auth/register endpoint or DataInitializer (Phase 5)
-- using environment variables.
-- =====================================================================

USE smart_travel_planner;

-- 1. ROLES
INSERT IGNORE INTO roles (name, description) VALUES
  ('ROLE_USER', 'Standard traveler account with personal planning and review access'),
  ('ROLE_ADMIN', 'Administrator account with destination, analytics, and user management access');

-- 2. DESTINATIONS (15 curated domestic & international records with real coordinates)
INSERT IGNORE INTO destinations (
  name, state_or_region, country, category, best_season, climate_type,
  description, avg_daily_cost, ideal_duration_days, latitude, longitude,
  rating, popularity_score, is_domestic, image_url, tags
) VALUES
  ('Jaipur', 'Rajasthan', 'India', 'Heritage', 'Oct-Mar', 'Semi-Arid',
   'Pink City renowned for Amber Fort, Hawa Mahal, royal palaces, vibrant bazaars, and Rajasthani cuisine.',
   3500.00, 4, 26.912434, 75.787271, 4.80, 92.50, 1,
   'https://images.unsplash.com/photo-1599661046289-e31897846e41?auto=format&fit=crop&w=900&q=80',
   'forts,palaces,culture,food,photography'),
  ('Goa', 'Goa', 'India', 'Beach', 'Nov-Feb', 'Tropical',
   'Sunlit Arabian Sea coastline featuring Portuguese heritage quarters, seafood shacks, and water sports.',
   4200.00, 4, 15.299326, 74.123996, 4.70, 95.00, 1,
   'https://images.unsplash.com/photo-1512343879784-a960bf40e7f2?auto=format&fit=crop&w=900&q=80',
   'beach,nightlife,water-sports,relaxation,seafood'),
  ('Manali', 'Himachal Pradesh', 'India', 'Mountain', 'Mar-Jun', 'Alpine',
   'Himalayan hill town surrounded by pine valleys, Solang Valley adventure sports, and snow peaks.',
   3800.00, 5, 32.239632, 77.188715, 4.70, 90.00, 1,
   'https://images.unsplash.com/photo-1626621341517-bbf3d9990a23?auto=format&fit=crop&w=900&q=80',
   'mountains,trekking,snow,adventure,cafes'),
  ('Kerala Backwaters', 'Kerala', 'India', 'Nature', 'Sep-Mar', 'Tropical',
   'Serene houseboat lagoons in Alleppey, misty tea estates, spice gardens, and Ayurvedic wellness.',
   4800.00, 5, 9.498067, 76.338848, 4.90, 89.00, 1,
   'https://images.unsplash.com/photo-1602216056096-3b40cc0c9944?auto=format&fit=crop&w=900&q=80',
   'houseboat,nature,wellness,tea,photography'),
  ('Udaipur', 'Rajasthan', 'India', 'Heritage', 'Oct-Mar', 'Semi-Arid',
   'City of Lakes offering shimmering palaces, sunset boat rides on Lake Pichola, and ornate temples.',
   4000.00, 3, 24.585445, 73.712479, 4.80, 88.50, 1,
   'https://images.unsplash.com/photo-1615836245337-f5b9b2303f10?auto=format&fit=crop&w=900&q=80',
   'lakes,palaces,romantic,heritage,food'),
  ('Rishikesh', 'Uttarakhand', 'India', 'Adventure', 'Sep-Apr', 'Subtropical',
   'Yoga capital by the Ganges featuring white-water rafting, suspension bridges, and Himalayan trails.',
   2600.00, 3, 30.086928, 78.267612, 4.70, 86.00, 1,
   'https://images.unsplash.com/photo-1600100397608-f010e589a399?auto=format&fit=crop&w=900&q=80',
   'rafting,yoga,spiritual,adventure,budget'),
  ('Ladakh', 'Ladakh', 'India', 'Adventure', 'May-Sep', 'High-Altitude Desert',
   'High-altitude monasteries, Pangong Lake, Nubra Valley dunes, and dramatic mountain passes.',
   5200.00, 7, 34.152586, 77.577049, 4.90, 91.00, 1,
   'https://images.unsplash.com/photo-1581793745862-99fde7fa73d2?auto=format&fit=crop&w=900&q=80',
   'road-trip,monasteries,lakes,adventure,mountains'),
  ('Coorg', 'Karnataka', 'India', 'Nature', 'Oct-Mar', 'Tropical Highland',
   'Rolling coffee plantations, Abbey Falls, misty viewpoints, and authentic Kodava cuisine.',
   3200.00, 3, 12.337495, 75.806908, 4.60, 82.00, 1,
   'https://images.unsplash.com/photo-1593693397690-362cb9666fc2?auto=format&fit=crop&w=900&q=80',
   'coffee,nature,weekend,waterfalls,relaxation'),
  ('Varanasi', 'Uttar Pradesh', 'India', 'Culture', 'Oct-Mar', 'Subtropical',
   'One of the oldest living cities with sunrise boat rides, evening Ganga Aarti, and silk weaving.',
   2400.00, 3, 25.317645, 82.973914, 4.70, 87.00, 1,
   'https://images.unsplash.com/photo-1561361058-c24cecae35ca?auto=format&fit=crop&w=900&q=80',
   'spiritual,culture,heritage,history,food'),
  ('Andaman Islands', 'Andaman & Nicobar', 'India', 'Beach', 'Nov-May', 'Tropical',
   'Crystal-clear coral lagoons, Radhanagar Beach, scuba diving, and lush island rainforests.',
   6000.00, 6, 11.740087, 92.658640, 4.80, 85.50, 1,
   'https://images.unsplash.com/photo-1589308078059-be1415eab4c3?auto=format&fit=crop&w=900&q=80',
   'beach,diving,island,nature,honeymoon'),
  ('Kyoto', 'Kansai', 'Japan', 'Culture', 'Mar-May', 'Temperate',
   'Historic shrines, Arashiyama bamboo grove, traditional tea houses, and cherry blossom gardens.',
   14500.00, 6, 35.011636, 135.768029, 4.90, 96.00, 0,
   'https://images.unsplash.com/photo-1493976040374-85c8e12f0c0e?auto=format&fit=crop&w=900&q=80',
   'temples,culture,food,cherry-blossom,photography'),
  ('Swiss Alps', 'Valais', 'Switzerland', 'Adventure', 'Jun-Sep', 'Alpine',
   'Scenic rail passes, turquoise glacial lakes, Zermatt vistas, and world-class alpine hiking.',
   22000.00, 7, 46.519653, 7.982124, 4.90, 94.00, 0,
   'https://images.unsplash.com/photo-1531366936337-7c912a4589a7?auto=format&fit=crop&w=900&q=80',
   'alps,snow,train,hiking,luxury'),
  ('Bali', 'Bali', 'Indonesia', 'Beach', 'Apr-Oct', 'Tropical',
   'Emerald rice terraces in Ubud, surf beaches, cliffside temples, and vibrant wellness cafes.',
   7200.00, 6, -8.340539, 115.091951, 4.80, 93.50, 0,
   'https://images.unsplash.com/photo-1537996194471-e657df975ab4?auto=format&fit=crop&w=900&q=80',
   'beach,wellness,culture,nature,surfing'),
  ('Singapore', 'Central', 'Singapore', 'Culture', 'Feb-Apr', 'Tropical',
   'Futuristic botanical gardens, diverse hawker food culture, waterfront skyline, and seamless transit.',
   13000.00, 4, 1.352083, 103.819836, 4.80, 91.50, 0,
   'https://images.unsplash.com/photo-1525625293386-3f8f99389edd?auto=format&fit=crop&w=900&q=80',
   'city,family,food,modern,shopping'),
  ('Paris', 'Ile-de-France', 'France', 'Heritage', 'Apr-Jun', 'Oceanic',
   'World-renowned museums, historic boulevards, artisan bakeries, and iconic Seine riverfront views.',
   18500.00, 5, 48.856613, 2.352222, 4.80, 97.00, 0,
   'https://images.unsplash.com/photo-1502602898657-3e91760cbb34?auto=format&fit=crop&w=900&q=80',
   'art,museums,heritage,food,romantic'),
  ('Munnar', 'Kerala', 'India', 'Mountain', 'Sep-Mar', 'Tropical Highland',
   'Rolling emerald tea gardens, Eravikulam National Park, misty peaks, and spice plantations.',
   3300.00, 3, 10.088918, 77.059525, 4.70, 84.00, 1,
   'https://images.unsplash.com/photo-1593693397690-362cb9666fc2?auto=format&fit=crop&w=900&q=80',
   'tea,mountains,nature,weekend,photography'),
  ('Darjeeling', 'West Bengal', 'India', 'Mountain', 'Mar-May', 'Subtropical Highland',
   'Himalayan hill station famous for Kanchenjunga sunrises, heritage toy train, and tea estates.',
   3000.00, 4, 27.041023, 88.266274, 4.60, 83.00, 1,
   'https://images.unsplash.com/photo-1544735716-392fe2489ffa?auto=format&fit=crop&w=900&q=80',
   'tea,train,mountains,sunrise,culture'),
  ('Hampi', 'Karnataka', 'India', 'Heritage', 'Oct-Feb', 'Semi-Arid',
   'UNESCO boulder-strewn landscape showcasing Vijayanagara temples, chariots, and riverfront ruins.',
   2200.00, 3, 15.335013, 76.460024, 4.80, 81.50, 1,
   'https://images.unsplash.com/photo-1590766940554-634a7ed41450?auto=format&fit=crop&w=900&q=80',
   'unesco,temples,history,budget,backpacking'),
  ('Ooty', 'Tamil Nadu', 'India', 'Nature', 'Oct-Jun', 'Subtropical Highland',
   'Nilgiri hill retreat with botanical gardens, Nilgiri Mountain Railway, lakes, and cool pine trails.',
   2900.00, 3, 11.410204, 76.695032, 4.50, 80.00, 1,
   'https://images.unsplash.com/photo-1506905925346-21bda4d32df4?auto=format&fit=crop&w=900&q=80',
   'hills,nature,family,lakes,weekend'),
  ('Mysuru', 'Karnataka', 'India', 'Heritage', 'Oct-Feb', 'Tropical Savanna',
   'Royal city known for illuminated Mysore Palace, Chamundi Hills, silk sarees, and classic sweets.',
   2500.00, 2, 12.295810, 76.639381, 4.60, 82.50, 1,
   'https://images.unsplash.com/photo-1600100397608-f010e589a399?auto=format&fit=crop&w=900&q=80',
   'palace,heritage,culture,family,food'),
  ('Shimla', 'Himachal Pradesh', 'India', 'Mountain', 'Mar-Jun', 'Subtropical Highland',
   'Classic colonial hill station featuring Mall Road, Jakhoo Temple, cedar forests, and winter snow.',
   3400.00, 3, 31.104814, 77.173403, 4.50, 86.50, 1,
   'https://images.unsplash.com/photo-1605649487212-47bdab064df7?auto=format&fit=crop&w=900&q=80',
   'mountains,snow,family,colonial,weekend'),
  ('Jaisalmer', 'Rajasthan', 'India', 'Heritage', 'Nov-Feb', 'Desert',
   'Golden City of the Thar Desert offering living sandstone fort, havelis, and Sam sand dune camps.',
   3200.00, 3, 26.915749, 70.908344, 4.70, 84.50, 1,
   'https://images.unsplash.com/photo-1599661046289-e31897846e41?auto=format&fit=crop&w=900&q=80',
   'desert,fort,camping,heritage,photography'),
  ('Spiti Valley', 'Himachal Pradesh', 'India', 'Adventure', 'Jun-Sep', 'High-Altitude Desert',
   'Remote cold-desert valley with Key Monastery, Chandratal Lake, fossils, and starry skies.',
   4600.00, 7, 32.246141, 78.034916, 4.90, 80.50, 1,
   'https://images.unsplash.com/photo-1581793745862-99fde7fa73d2?auto=format&fit=crop&w=900&q=80',
   'road-trip,monasteries,adventure,mountains,stargazing'),
  ('Shillong', 'Meghalaya', 'India', 'Nature', 'Sep-May', 'Subtropical Highland',
   'Scotland of the East offering waterfalls, living root bridges nearby, lakes, and indie music cafes.',
   3100.00, 4, 25.578773, 91.893254, 4.70, 79.50, 1,
   'https://images.unsplash.com/photo-1506744038136-46273834b3fb?auto=format&fit=crop&w=900&q=80',
   'waterfalls,nature,hills,music,adventure'),
  ('Pondicherry', 'Puducherry', 'India', 'Beach', 'Oct-Mar', 'Tropical',
   'Charming French Quarter streets, golden sunrise beaches, cozy cafes, and Auroville serenity.',
   3000.00, 3, 11.941592, 79.808313, 4.50, 83.50, 1,
   'https://images.unsplash.com/photo-1507525428034-b723cf961d3e?auto=format&fit=crop&w=900&q=80',
   'beach,cafes,french-quarter,weekend,relaxation'),
  ('Bangkok', 'Central', 'Thailand', 'Culture', 'Nov-Feb', 'Tropical',
   'Energetic metropolis uniting ornate temples, floating markets, night street food, and rooftop views.',
   6200.00, 4, 13.756331, 100.501765, 4.60, 90.50, 0,
   'https://images.unsplash.com/photo-1508009603885-50cf7c579365?auto=format&fit=crop&w=900&q=80',
   'street-food,temples,shopping,nightlife,culture'),
  ('Dubai', 'Dubai', 'UAE', 'Adventure', 'Nov-Mar', 'Arid Desert',
   'Skyline landmarks, desert dune safaris, luxury marinas, waterfront promenades, and global dining.',
   15500.00, 5, 25.204849, 55.270783, 4.70, 92.00, 0,
   'https://images.unsplash.com/photo-1512453979798-5ea266f8880c?auto=format&fit=crop&w=900&q=80',
   'desert-safari,modern,shopping,luxury,family'),
  ('Santorini', 'South Aegean', 'Greece', 'Beach', 'May-Oct', 'Mediterranean',
   'Iconic cliffside whitewashed villages, volcanic caldera sunsets, blue domes, and coastal sailing.',
   16500.00, 5, 36.393156, 25.461509, 4.80, 91.00, 0,
   'https://images.unsplash.com/photo-1570077188670-e3a8d69ac5ff?auto=format&fit=crop&w=900&q=80',
   'island,sunset,romantic,beach,photography'),
  ('Rome', 'Lazio', 'Italy', 'Heritage', 'Apr-Jun', 'Mediterranean',
   'Eternal City packed with the Colosseum, Roman Forum, Vatican museums, piazzas, and trattorias.',
   15000.00, 5, 41.902784, 12.496366, 4.80, 93.00, 0,
   'https://images.unsplash.com/photo-1552832230-c0197dd311b5?auto=format&fit=crop&w=900&q=80',
   'history,architecture,food,heritage,museums'),
  ('Maldives', 'Kaafu', 'Maldives', 'Beach', 'Nov-Apr', 'Tropical',
   'Turquoise atolls, coral reefs, overwater villas, snorkeling, and serene private island escapes.',
   24000.00, 5, 3.202778, 73.220680, 4.90, 94.50, 0,
   'https://images.unsplash.com/photo-1514282401047-d79a71a590e8?auto=format&fit=crop&w=900&q=80',
   'beach,island,luxury,diving,honeymoon');

-- 3. HOTELS (Sample stays linked by destination name)
INSERT IGNORE INTO hotels (destination_id, name, tier, price_per_night, rating, address, amenities)
SELECT d.id, h.name, h.tier, h.price_per_night, h.rating, h.address, h.amenities
FROM (
  SELECT 'Jaipur' AS dest_name, 'Zostel Jaipur' AS name, 'BUDGET' AS tier, 950.00 AS price_per_night, 4.40 AS rating, 'MI Road, Jaipur' AS address, 'WiFi,Rooftop,Tours' AS amenities
  UNION ALL SELECT 'Jaipur', 'Umaid Bhawan Heritage House', 'MID_RANGE', 4200.00, 4.70, 'Bani Park, Jaipur', 'Pool,Breakfast,Heritage Decor'
  UNION ALL SELECT 'Jaipur', 'Rambagh Palace', 'LUXURY', 32000.00, 4.95, 'Bhawani Singh Rd, Jaipur', 'Spa,Fine Dining,Gardens'
  UNION ALL SELECT 'Goa', 'Pappi Chulo Hostel', 'BUDGET', 1100.00, 4.30, 'Vagator, North Goa', 'WiFi,Pool,Cafe'
  UNION ALL SELECT 'Goa', 'Santana Beach Resort', 'MID_RANGE', 4800.00, 4.65, 'Candolim, Goa', 'Beach Access,Pool,Breakfast'
  UNION ALL SELECT 'Manali', 'Snow Valley Resorts', 'MID_RANGE', 3900.00, 4.60, 'Log Huts Area, Manali', 'Mountain View,Heating,Parking'
  UNION ALL SELECT 'Kerala Backwaters', 'Lake Canopy Resort', 'MID_RANGE', 5600.00, 4.75, 'Alleppey Backwaters', 'Pool,Kayaking,Ayurveda'
  UNION ALL SELECT 'Kyoto', 'Piece Hostel Sanjo', 'BUDGET', 3600.00, 4.65, 'Nakagyo Ward, Kyoto', 'WiFi,Shared Kitchen,Bike Rental'
  UNION ALL SELECT 'Kyoto', 'Hotel Gracery Kyoto Sanjo', 'MID_RANGE', 9800.00, 4.70, 'Teramachi, Kyoto', 'Breakfast,Central Location,WiFi'
  UNION ALL SELECT 'Bali', 'Alaya Resort Ubud', 'LUXURY', 12500.00, 4.85, 'Ubud, Bali', 'Spa,Infinity Pool,Rice Terrace View'
  UNION ALL SELECT 'Paris', 'Generator Paris', 'BUDGET', 5200.00, 4.20, 'Place du Colonel Fabien, Paris', 'WiFi,Terrace,Cafe'
  UNION ALL SELECT 'Paris', 'Hotel Le Marais Boutique', 'MID_RANGE', 14500.00, 4.60, 'Le Marais, Paris', 'Breakfast,Metro Access,WiFi'
  UNION ALL SELECT 'Paris', 'Shangri-La Paris', 'LUXURY', 68000.00, 4.90, '16th Arrondissement, Paris', 'Eiffel View,Spa,Fine Dining'
  UNION ALL SELECT 'Goa', 'Taj Fort Aguada Resort & Spa', 'LUXURY', 21000.00, 4.85, 'Sinquerim, North Goa', 'Ocean View,Spa,Pool'
  UNION ALL SELECT 'Manali', 'Zostel Manali', 'BUDGET', 850.00, 4.45, 'Old Manali', 'WiFi,Cafe,Mountain View'
  UNION ALL SELECT 'Manali', 'Span Resort and Spa', 'LUXURY', 14500.00, 4.75, 'Kullu-Manali Highway', 'River View,Spa,Pool'
  UNION ALL SELECT 'Kerala Backwaters', 'Zostel Alleppey', 'BUDGET', 900.00, 4.40, 'Alleppey Beach Rd', 'WiFi,Cycles,Common Lounge'
  UNION ALL SELECT 'Kerala Backwaters', 'Marari Beach Resort', 'LUXURY', 18500.00, 4.85, 'Mararikulam, Alleppey', 'Private Beach,Ayurveda,Pool'
  UNION ALL SELECT 'Udaipur', 'Moustache Udaipur', 'BUDGET', 950.00, 4.50, 'Ghangaur Ghat, Udaipur', 'Lake View Rooftop,WiFi,Cafe'
  UNION ALL SELECT 'Udaipur', 'Jagat Niwas Palace', 'MID_RANGE', 5500.00, 4.75, 'Lal Ghat, Lake Pichola', 'Lake View,Heritage Rooms,Dining'
  UNION ALL SELECT 'Udaipur', 'Taj Lake Palace', 'LUXURY', 45000.00, 4.95, 'Lake Pichola, Udaipur', 'Boat Arrival,Spa,Royal Suites'
  UNION ALL SELECT 'Rishikesh', 'Zostel Rishikesh', 'BUDGET', 750.00, 4.50, 'Laxman Jhula, Rishikesh', 'WiFi,Cafe,Rafting Desk'
  UNION ALL SELECT 'Rishikesh', 'Aloha On The Ganges', 'MID_RANGE', 6200.00, 4.70, 'Tapovan, Rishikesh', 'River View,Pool,Yoga'
  UNION ALL SELECT 'Rishikesh', 'Ananda In The Himalayas', 'LUXURY', 42000.00, 4.95, 'Narendra Nagar, Rishikesh', 'Wellness Spa,Yoga,Fine Dining'
  UNION ALL SELECT 'Ladakh', 'Zostel Leh', 'BUDGET', 1100.00, 4.60, 'Karzoo, Leh', 'WiFi,Mountain Terrace,Tours'
  UNION ALL SELECT 'Ladakh', 'The Grand Dragon Ladakh', 'MID_RANGE', 9500.00, 4.75, 'Old Road, Sheynam, Leh', 'Heating,Oxygen Support,Dining'
  UNION ALL SELECT 'Ladakh', 'Chamba Camp Thiksey', 'LUXURY', 32000.00, 4.90, 'Thiksey, Ladakh', 'Luxury Tents,Guided Tours,Dining'
  UNION ALL SELECT 'Coorg', 'Zostel Coorg', 'BUDGET', 900.00, 4.45, 'Madikeri, Coorg', 'WiFi,Coffee Estate,Bonfire'
  UNION ALL SELECT 'Coorg', 'Club Mahindra Madikeri', 'MID_RANGE', 6500.00, 4.60, 'Galibeedu Rd, Coorg', 'Pool,Spa,Plantation Walk'
  UNION ALL SELECT 'Coorg', 'Taj Madikeri Resort & Spa', 'LUXURY', 22000.00, 4.90, 'Madikeri, Coorg', 'Forest View,Infinity Pool,Spa'
  UNION ALL SELECT 'Varanasi', 'Moustache Varanasi', 'BUDGET', 750.00, 4.40, 'Assi Ghat, Varanasi', 'WiFi,Rooftop,Boat Tours'
  UNION ALL SELECT 'Varanasi', 'BrijRama Palace', 'LUXURY', 26000.00, 4.90, 'Darbhanga Ghat, Varanasi', 'Riverfront,Heritage,Boat Transfer'
  UNION ALL SELECT 'Andaman Islands', 'Symphony Palms Beach Resort', 'MID_RANGE', 5800.00, 4.55, 'Havelock Island', 'Beachfront,Dive Center,Dining'
  UNION ALL SELECT 'Andaman Islands', 'Taj Exotica Resort & Spa', 'LUXURY', 34000.00, 4.95, 'Radhanagar Beach, Havelock', 'Private Villas,Spa,Beach'
  UNION ALL SELECT 'Munnar', 'Tea County Munnar', 'MID_RANGE', 4600.00, 4.60, 'Ikka Nagar, Munnar', 'Valley View,Breakfast,Spa'
  UNION ALL SELECT 'Munnar', 'Windermere Estate', 'LUXURY', 13500.00, 4.85, 'Pothamedu, Munnar', 'Coffee Estate,Pool,Views'
  UNION ALL SELECT 'Darjeeling', 'Mayfair Darjeeling', 'LUXURY', 12000.00, 4.80, 'The Mall, Darjeeling', 'Heritage,Spa,Mountain Views'
  UNION ALL SELECT 'Hampi', 'Mowgli Guesthouse', 'BUDGET', 950.00, 4.50, 'Hampi Bazaar', 'WiFi,River View,Bikes'
  UNION ALL SELECT 'Hampi', 'Evolve Back Kamalapura Palace', 'LUXURY', 28000.00, 4.95, 'Kamalapura, Hampi', 'Royal Suites,Pool,Tours'
  UNION ALL SELECT 'Ooty', 'Sterling Ooty Fern Hill', 'MID_RANGE', 4400.00, 4.45, 'Fern Hill, Ooty', 'Valley View,Restaurant,Parking'
  UNION ALL SELECT 'Mysuru', 'Radisson Blu Plaza Mysuru', 'MID_RANGE', 5200.00, 4.65, 'MG Road, Mysuru', 'Pool,Breakfast,Spa'
  UNION ALL SELECT 'Shimla', 'The Oberoi Cecil', 'LUXURY', 21000.00, 4.90, 'Chaura Maidan, Shimla', 'Heated Pool,Spa,Heritage'
  UNION ALL SELECT 'Jaisalmer', 'Suryagarh Jaisalmer', 'LUXURY', 24000.00, 4.90, 'Sam Road, Jaisalmer', 'Desert Fort,Pool,Fine Dining'
  UNION ALL SELECT 'Spiti Valley', 'Zostel Spiti', 'BUDGET', 1000.00, 4.65, 'Kaza, Spiti', 'Common Lounge,Mountain View,WiFi'
  UNION ALL SELECT 'Shillong', 'Polo Towers Shillong', 'MID_RANGE', 4800.00, 4.50, 'Oakland, Shillong', 'Central Location,Dining,Parking'
  UNION ALL SELECT 'Pondicherry', 'Promenade Pondicherry', 'MID_RANGE', 5900.00, 4.65, 'White Town, Pondicherry', 'Sea View,Pool,Breakfast'
  UNION ALL SELECT 'Kyoto', 'The Ritz-Carlton Kyoto', 'LUXURY', 62000.00, 4.95, 'Kamogawa Riverfront, Kyoto', 'River View,Spa,Fine Dining'
  UNION ALL SELECT 'Swiss Alps', 'Youth Hostel Interlaken', 'BUDGET', 6200.00, 4.40, 'Interlaken, Switzerland', 'Rail Access,Breakfast,WiFi'
  UNION ALL SELECT 'Swiss Alps', 'Hotel Victoria Jungfrau', 'LUXURY', 54000.00, 4.90, 'Interlaken, Switzerland', 'Alpine View,Spa,Fine Dining'
  UNION ALL SELECT 'Bali', 'Puri Garden Hotel & Hostel', 'BUDGET', 2200.00, 4.65, 'Ubud, Bali', 'Pool,Yoga,Breakfast'
  UNION ALL SELECT 'Singapore', 'CapsulePod Boutique Hostel', 'BUDGET', 3800.00, 4.30, 'Chinatown, Singapore', 'WiFi,MRT Access,Breakfast'
  UNION ALL SELECT 'Singapore', 'Marina Bay Sands', 'LUXURY', 48000.00, 4.90, 'Bayfront Ave, Singapore', 'Infinity Pool,SkyPark,Dining'
  UNION ALL SELECT 'Bangkok', 'Lub d Bangkok Siam', 'BUDGET', 1800.00, 4.55, 'Siam, Bangkok', 'BTS Access,Cafe,WiFi'
  UNION ALL SELECT 'Bangkok', 'Mandarin Oriental Bangkok', 'LUXURY', 39000.00, 4.95, 'Chao Phraya River, Bangkok', 'Riverfront,Spa,Fine Dining'
  UNION ALL SELECT 'Dubai', 'Rove Downtown Dubai', 'MID_RANGE', 9200.00, 4.70, 'Downtown Dubai', 'Burj View,Pool,Metro Access'
  UNION ALL SELECT 'Dubai', 'Atlantis The Palm', 'LUXURY', 38000.00, 4.90, 'Palm Jumeirah, Dubai', 'Beach,Waterpark,Fine Dining'
  UNION ALL SELECT 'Santorini', 'Kavalari Hotel', 'MID_RANGE', 14000.00, 4.70, 'Fira, Santorini', 'Caldera View,Terrace,Breakfast'
  UNION ALL SELECT 'Santorini', 'Canaves Oia Suites', 'LUXURY', 58000.00, 4.95, 'Oia, Santorini', 'Infinity Pool,Sunset View,Spa'
  UNION ALL SELECT 'Rome', 'The Beehive Hostel', 'BUDGET', 4400.00, 4.55, 'Termini, Rome', 'WiFi,Cafe,Garden'
  UNION ALL SELECT 'Rome', 'Hotel Hassler Roma', 'LUXURY', 52000.00, 4.90, 'Spanish Steps, Rome', 'Panoramic View,Fine Dining,Spa'
  UNION ALL SELECT 'Maldives', 'Maafushi Inn', 'BUDGET', 5500.00, 4.45, 'Maafushi Island', 'Beach Access,Snorkeling,Breakfast'
  UNION ALL SELECT 'Maldives', 'Soneva Fushi', 'LUXURY', 95000.00, 4.98, 'Baa Atoll, Maldives', 'Overwater Villa,Private Beach,Spa'
) AS h
JOIN destinations d ON d.name = h.dest_name;

-- 4. RESTAURANTS (Sample dining linked by destination name)
INSERT IGNORE INTO restaurants (destination_id, name, cuisine_type, price_level, avg_cost_for_two, rating, address, is_vegetarian_friendly)
SELECT d.id, r.name, r.cuisine_type, r.price_level, r.avg_cost_for_two, r.rating, r.address, r.is_veg
FROM (
  SELECT 'Jaipur' AS dest_name, 'Laxmi Mishthan Bhandar' AS name, 'Rajasthani' AS cuisine_type, 'MODERATE' AS price_level, 900.00 AS avg_cost_for_two, 4.60 AS rating, 'Johari Bazaar, Jaipur' AS address, 1 AS is_veg
  UNION ALL SELECT 'Jaipur', 'Tapri Central', 'Indian Cafe', 'BUDGET', 650.00, 4.70, 'C-Scheme, Jaipur', 1
  UNION ALL SELECT 'Goa', 'Fisherman''s Wharf', 'Goan Seafood', 'MODERATE', 1600.00, 4.65, 'Cavelossim, South Goa', 1
  UNION ALL SELECT 'Manali', 'Cafe 1947', 'Continental', 'MODERATE', 1100.00, 4.60, 'Old Manali', 1
  UNION ALL SELECT 'Kerala Backwaters', 'Cassia Restaurant', 'Kerala Coastal', 'MODERATE', 1000.00, 4.55, 'Alleppey', 1
  UNION ALL SELECT 'Kyoto', 'Nishiki Market Food Stalls', 'Japanese Street Food', 'MODERATE', 2400.00, 4.80, 'Nakagyo Ward, Kyoto', 1
  UNION ALL SELECT 'Bali', 'Locavore To Go', 'Indonesian Fusion', 'MODERATE', 2200.00, 4.75, 'Ubud, Bali', 1
  UNION ALL SELECT 'Singapore', 'Maxwell Food Centre', 'Hawker', 'BUDGET', 950.00, 4.80, 'Chinatown, Singapore', 1
  UNION ALL SELECT 'Paris', 'L''As du Fallafel', 'Middle Eastern', 'BUDGET', 1800.00, 4.65, 'Le Marais, Paris', 1
) AS r
JOIN destinations d ON d.name = r.dest_name;
