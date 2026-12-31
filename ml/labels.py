"""Which category a place or a phrase belongs to. This is the part a person decided, so read it critically."""

CATEGORIES = ["Food", "Groceries", "Transport", "Bills", "Rent", "Shopping", "Health", "Entertainment", "Education", "Travel", "Other"]

# OpenStreetMap's kinds of places. A kind that isn't here is left out, because it
# fits none of the categories or several: a hostel can be a holiday or the rent.
PLACES = {
    "Food": "amenity=restaurant fast_food cafe bar pub ice_cream food_court; shop=bakery confectionery pastry tea coffee beverages",
    "Groceries": "shop=supermarket convenience greengrocer butcher dairy general grocery seafood spices farm dry_fruits rice",
    "Transport": "amenity=fuel parking car_wash car_rental bicycle_rental; shop=car_repair motorcycle_repair car_parts tyres",
    "Shopping": "shop=clothes jewelry electronics shoes mobile_phone furniture mall department_store gift bag watches hardware computer sports "
    "toys stationery books fabric fashion_accessories appliance houseware bed cosmetics boutique electrical interior_decoration bicycle florist perfumery",
    "Health": "amenity=pharmacy hospital clinic dentist doctors health_post; shop=chemist medical_supply optician; leisure=fitness_centre; "
    "healthcare=hospital clinic pharmacy centre dentist doctor laboratory alternative blood_bank physiotherapist optometrist",
    "Entertainment": "amenity=cinema theatre; leisure=amusement_arcade bowling_alley water_park sports_centre swimming_pool; tourism=museum zoo theme_park",
    "Education": "amenity=school college university kindergarten library language_school",
    "Travel": "tourism=hotel guest_house; shop=travel_agency",
    "Other": "shop=beauty hairdresser laundry dry_cleaning tailor copyshop pet photo",
}
KIND = {f"{part.split('=')[0].strip()}={kind}": category for category, text in PLACES.items() for part in text.split(";") for kind in part.split("=")[1].split()}

# What isn't on a map: apps, bills and rent. Well-known names, written down from general knowledge.
BRANDS = {
    "Food": "swiggy, zomato, eatsure, magicpin, eatclub, faasos, box8, freshmenu, dominos, pizza hut, kfc, burger king, starbucks, haldirams",
    "Groceries": "blinkit, zepto, bigbasket, swiggy instamart, instamart, jiomart, dmart, dunzo, country delight, licious, grofers, amazon fresh, milkbasket, "
    "natures basket, spencers, reliance fresh, reliance smart, star bazaar, more supermarket",
    "Transport": "uber, ola, ola cabs, rapido, namma yatri, indrive, blusmart, fastag, metro card, dmrc, delhi metro, namma metro, mumbai metro, hyderabad metro, "
    "indian oil, iocl, bharat petroleum, bpcl, hindustan petroleum, hpcl, hp petrol, shell, nayara, yulu, bounce, park plus, best bus, bmtc, dtc, uber india",
    "Bills": "airtel, airtel prepaid, airtel postpaid, airtel broadband, jio, jio prepaid, jio fiber, jio recharge, vodafone idea, vi postpaid, bsnl, act fibernet, hathway, "
    "tata play, tata sky, dish tv, d2h, tata power, adani electricity, bescom, bses rajdhani, bses yamuna, msedcl, mahavitaran, tneb, tangedco, cesc, pspcl, uppcl, kseb, tsspdcl, "
    "torrent power, indane gas, hp gas, bharat gas, mahanagar gas, indraprastha gas, igl, delhi jal board, bwssb, water board, municipal corporation, "
    "property tax, billdesk, bharat billpay, bbps, euronet, eps recharge",
    "Rent": "nobroker rent, nobroker, housing com rent, magicbricks rent, cred rent, redgirraffe, nestaway, stanza living, zolo stays, house owner, landlord, property owner",
    "Shopping": "amazon, amzn, amazon pay, flipkart, myntra, ajio, meesho, nykaa, tata cliq, snapdeal, croma, reliance digital, vijay sales, decathlon, ikea, "
    "pepperfry, urban ladder, lenskart, firstcry, lifestyle, shoppers stop, pantaloons, westside, zudio, max fashion, reliance trends, zara, uniqlo, bewakoof, boat lifestyle",
    "Health": "pharmeasy, netmeds, tata 1mg, 1mg, practo, apollo pharmacy, apollo hospitals, medplus, wellness forever, truemeds, dr lal pathlabs, thyrocare, metropolis, "
    "cult fit, cultfit, golds gym, healthians, max healthcare, fortis, manipal hospital, narayana health",
    "Entertainment": "netflix, amazon prime, prime video, hotstar, jiohotstar, disney hotstar, spotify, youtube premium, apple music, gaana, jiosaavn, sony liv, zee5, "
    "bookmyshow, book my show, pvr, inox, pvr inox, cinepolis, audible, steam games, playstation, xbox, dream11, wonderla, paytm insider, district",
    "Education": "udemy, coursera, unacademy, byjus, vedantu, physics wallah, upgrad, simplilearn, great learning, scaler, skillshare, duolingo, cuemath, kumon, "
    "allen career institute, aakash institute, fiitjee, whitehat jr, khan academy, testbook, kidzee, eurokids",
    "Travel": "irctc, makemytrip, goibibo, cleartrip, yatra, ixigo, easemytrip, redbus, abhibus, indigo, indigo airlines, air india, vistara, akasa air, spicejet, airbnb, "
    "oyo, oyo rooms, booking com, agoda, treebo, fabhotels, zoomcar, ksrtc, msrtc, taj hotels, emirates",
    "Other": "zerodha, groww, upstox, kuvera, mutual fund sip, sip, ppf, nps contribution, lic premium, lic, hdfc life, icici prudential, star health insurance, policybazaar, acko, "
    "bajaj allianz, max bupa, bajaj finance, home loan emi, personal loan, car loan emi, emi, loan repayment, credit card bill, cred, atm withdrawal, cash withdrawal, annual card fee, bank charges, "
    "sms alert charges, late payment fee, overdraft interest, gst on charges, self transfer, transfer to savings, donation, temple, giveindia, urban company, lakme salon, jawed habib, naturals salon",
}

# What people type themselves.
PHRASES = {
    "Food": "lunch, dinner, breakfast, snacks, tea, chai, coffee, biryani, pizza, momos, dosa, thali, juice, ice cream, sweets, office canteen, mess bill, tiffin, food order, dinner with friends, "
    "birthday cake, street food, lunch at work, paneer, samosa, dhaba, bakery",
    "Groceries": "groceries, vegetables, sabzi, fruits, milk, doodh, eggs, rice, atta, dal, kirana, ration, bread, chicken, fish, weekly shopping, oil and spices, kirana store, monthly ration, curd",
    "Transport": "auto, auto ride, rickshaw, cab, taxi, taxi to work, bus ticket, bus pass, metro recharge, petrol, diesel, fuel, cng, parking, toll, bike service, car service, puncture, car wash, driver",
    "Bills": "electricity bill, bijli bill, light bill, water bill, gas bill, gas cylinder, internet bill, wifi, broadband, mobile recharge, phone bill, dth recharge, maintenance, society maintenance, postpaid bill",
    "Rent": "rent, house rent, flat rent, room rent, pg rent, monthly rent, rent for december, office rent, rent deposit, hostel rent, kiraya",
    "Shopping": "clothes, shoes, shirt, jeans, saree, kurta, jacket, headphones, laptop, phone, phone cover, gift, birthday gift, furniture, watch, bag, toys, bedsheet, kitchen items, books",
    "Health": "medicine, medicines, doctor, doctor visit, dentist, dental treatment, hospital, blood test, xray, eye checkup, spectacles, physiotherapy, gym, gym membership, vaccine, health checkup, pharmacy, vitamins",
    "Entertainment": "movie, movie tickets, cinema, concert, cricket match tickets, games, video game, subscription, music subscription, theme park, museum, bowling, party, ott, show tickets",
    "Education": "school fees, college fees, tuition, tuition fees, exam fee, course, online course, coaching, notebook and pens, stationery for school, semester fee, admission fee, school van, library fee",
    "Travel": "flight, flight ticket, train ticket, hotel, hotel booking, trip, goa trip, holiday, visa fee, luggage, homestay, airport transfer, tour package, resort",
    "Other": "haircut, salon, laundry, dry cleaning, tailor, donation, charity, temple, insurance, loan, emi, credit card, bank fee, atm, cash, investment, tax, pet food, vet, photocopy, courier, maid salary, lent to friend",
}
split = lambda table: {category: [x.strip() for x in text.split(",")] for category, text in table.items()}
BRANDS, PHRASES = split(BRANDS), split(PHRASES)

# The public test set uses other categories. Salary and income aren't expenses, so they are left out.
PUBLIC = {
    "Groceries": "Groceries", "Eating Out": "Food", "Kids Activities": "Education", "Shopping & Clothing": "Shopping", "Medicine & Pharmacy": "Health",
    "Hospital & Medical": "Health", "Utilities": "Bills", "Rent & Mortgage": "Rent", "Transportation & Gas": "Transport", "Entertainment & Subscriptions": "Entertainment",
    "Travel": "Travel", "Education": "Education", "Loan Payment": "Other", "Insurance": "Other", "Personal Care": "Other", "Investments & Savings Transfer": "Other",
    "ATM & Cash": "Other", "Fees & Interest": "Other", "Internal Transfer": "Other",
}  # fmt: skip

# What most apps do instead of learning: look for a known word. Used as the comparison.
RULES = {
    "Health": "hospital clinic medical medicals pharmacy pharma dental doctor diagnostics lab optical opticals gym fitness health ayurveda",
    "Education": "school college university academy institute library classes vidyalaya",
    "Travel": "hotel lodge residency travels tours inn resort",
    "Food": "restaurant cafe bakery sweets dhaba kitchen biryani pizza bar food foods hotel mess juice chai coffee tea",
    "Groceries": "supermarket mart kirana provision stores vegetables fruits dairy milk chicken grocery general",
    "Shopping": "fashion textiles jewellers jewellery electronics mobiles mobile furniture footwear shoes boutique collection sarees hardware collections",
    "Transport": "petrol fuel motors tyres automobiles parking service",
    "Entertainment": "cinema cinemas theatre museum sports club",
    "Other": "salon beauty parlour laundry tailors xerox spa",
}
RULES = {category: text.split() for category, text in RULES.items()}
