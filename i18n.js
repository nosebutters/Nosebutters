/* Romanian option. The app is written in English; when Romanian is on, visible text is swapped
   using the list below (whole phrases first, then patterns for text with numbers in it).
   Bulletin text from Meteo Romania is already Romanian and is left as it is. */
(() => {
  const T = window.Tura; if (!T) return;
  const KEY = 'tura.lang';
  const RO = {
    // verdict and folding sections
    'No signal: showing the saved Topo map': 'Fără semnal: se afișează harta Topo salvată', 'The avalanche report is out of date': 'Buletinul de avalanșe nu mai este actual', 'The saved forecast is too old for a verdict.': 'Prognoza salvată e prea veche pentru o evaluare.',
    "Today's avalanche terrain": "Terenul cu risc de avalanșă azi", "Slope direction": "Direcția pantelor", "Snow cover from satellite": "Zăpadă văzută din satelit", "Snow seen in the last 3 days": "Zăpadă văzută în ultimele 3 zile", "4–7 days ago": "acum 4–7 zile", "No colour: no snow, or clouds in the way. Rough, about 400 m.": "Fără culoare: fără zăpadă sau nori. Aproximativ, cam 400 m.", "North": "Nord", "East": "Est", "South": "Sud", "West": "Vest", "Steep and named in today's report": "Abrupt și numit în buletinul de azi", "Other steep slopes": "Alte pante abrupte", "Steep slopes, 30° or more": "Pante abrupte, 30° sau mai mult", "Zoom in to see it.": "Apropie harta ca să vezi.", "No valid report here: only steepness is shown.": "Fără buletin valabil aici: se vede doar înclinarea.", "The report here names no slopes: only steepness is shown.": "Buletinul de aici nu numește pante: se vede doar înclinarea.", "Grey is not a sign of safe ground. Small cliffs and gullies can be missing.": "Griul nu înseamnă teren sigur. Pot lipsi stânci și vâlcele mici.", "Zoomed in to show slopes": "Am apropiat harta ca să se vadă pantele", "No terrain data without a signal here.": "Fără date despre teren aici, fără semnal.", "Height": "Altitudine", "Avalanche steep": "Înclinare de avalanșă", "Steepness": "Înclinare", "Nearly flat": "Aproape plat", "Faces north": "Spre nord", "Faces north-east": "Spre nord-est", "Faces east": "Spre est", "Faces south-east": "Spre sud-est", "Faces south": "Spre sud", "Faces south-west": "Spre sud-vest", "Faces west": "Spre vest", "Faces north-west": "Spre nord-vest", "Full conditions here ›": "Condițiile complete aici ›",
    "Save this area for offline": "Salvează zona pentru offline", "Keeps the map you see now (and closer zooms) on this device, for when there is no signal.": "Păstrează harta pe care o vezi acum (și mai de aproape) pe acest dispozitiv, pentru când nu e semnal.",
    "Report": "Raportează", "Report a danger": "Raportează un pericol", "Danger reports from people": "Pericole raportate de oameni", "Cracks or \"whumpf\"": "Fisuri sau „whumpf”", "Cornice": "Cornișă", "Ice": "Gheață", "Bear": "Urs", "Sheepdogs": "Câini de stână", "Viper": "Viperă", "Falling rocks": "Căderi de pietre", "Fallen trees": "Copaci căzuți", "Damaged path": "Potecă distrusă", "Broken bridge": "Pod rupt", "High water": "Apă mare", "Markings missing": "Marcaj lipsă", "Road blocked": "Drum blocat", "Logging": "Exploatare forestieră", "Other danger": "Alt pericol", "Snow and ice": "Zăpadă și gheață", "Animals": "Animale", "Path and road": "Potecă și drum", "What did you see?": "Ce ai văzut?", "No reports doesn't mean it's safe. In an emergency, call 112.": "Lipsa raportărilor nu înseamnă că e sigur. În caz de urgență, sună la 112.", "Placed where you are now. Tap the map to move it.": "Pus unde ești acum. Atinge harta ca să-l muți.", "Tap the map, or drag the pin, to where it is.": "Atinge harta sau trage semnul acolo unde este.", "Seen": "Văzut", "Just now": "Chiar acum", "A few hours ago": "Acum câteva ore", "Add a note (optional)": "Adaugă o notă (opțional)", "Send report": "Trimite", "Everyone can see the place and the note, but not your name.": "Oricine poate vedea locul și nota, dar nu și numele tău.", "Zoomed in: check that the pin is in the right place": "Am apropiat harta: verifică dacă semnul e la locul potrivit", "Thanks. Your report is on its way.": "Mulțumim. Raportul e pe drum.", "Saved. It will be sent when there's a signal.": "Salvat. Se trimite când e semnal.", "Still there": "Încă acolo", "Gone": "Nu mai e", "Gone, remove it": "Nu mai e, șterge", "Thanks, noted": "Mulțumim, am notat", "Sign in first: Saved list, Account": "Conectează-te întâi: Salvate, Cont", "One person says it is gone": "O persoană spune că nu mai e", "Waiting for a signal. Only you can see it for now.": "Așteaptă semnal. Deocamdată îl vezi doar tu.", "Waiting: sign in to send it. Only you can see it.": "În așteptare: conectează-te ca să-l trimiți. Îl vezi doar tu.", "This couldn't be sent. Only you can see it.": "Nu s-a putut trimite. Îl vezi doar tu.", "A report couldn't be sent. Tap its pin to remove it.": "Un raport nu s-a putut trimite. Atinge semnul ca să-l ștergi.", "Close the route first": "Închide întâi traseul", "Report a danger here ›": "Raportează un pericol aici ›", "Remove": "Elimină", "Removed": "Eliminat",
    "One last step": "Un ultim pas", "Sign in first": "Conectează-te întâi", "Sign in with Google and your report is sent. It is kept on this device until then.": "Conectează-te cu Google și raportul se trimite. Până atunci rămâne pe acest dispozitiv.", "Sign in with Google to answer reports from other people.": "Conectează-te cu Google ca să răspunzi la raportările altora.", "You only do this once. Other people never see your name or email.": "Faci asta o singură dată. Ceilalți nu îți văd numele sau emailul.", "Signed in. Your report is on its way.": "Conectat. Raportul e pe drum.", "Signed in": "Conectat",
    "Fly in 3D": "Zbor 3D", "Fly along the route in the 3D view": "Zboară de-a lungul traseului în vederea 3D", "Sun and look": "Soare și aspect", "Winter": "Iarnă", "Satellite": "Satelit", "The sun is down": "Soarele a apus", "Snow is drawn above this height. It is a picture, not a measurement.": "Zăpada e desenată peste această altitudine. E o imagine, nu o măsurătoare.", "Fly along the route": "Zboară pe traseu", "Stop flying": "Oprește zborul", "Play the day": "Derulează ziua", "Time of day": "Ora", "Snow line": "Limita zăpezii",
    'Type': 'Tip', 'Best conditions': 'Condiții bune', 'Nearest': 'Apropiate', 'Favourites': 'Favorite', 'Others': 'Celelalte', 'Add to favourites': 'Adaugă la favorite', 'Remove from favourites': 'Scoate de la favorite', 'Ridges': 'Creste', 'Wind on ridges': 'Vânt pe creste', 'Measured snow': 'Zăpadă măsurată', 'Patches': 'Petice', 'Slab': 'Placă', 'Loose snow': 'Zăpadă mobilă', 'Gliding': 'Alunecare', 'Read all': 'Citește tot', 'Show less': 'Arată mai puțin',
    'What can happen': 'Ce se poate întâmpla', 'Inside the snow': 'În stratul de zăpadă', 'Mountain weather': 'Vremea la munte', 'Tomorrow': 'Mâine', 'Typical danger pattern': 'Tipar de pericol', 'Last 7 days': 'Ultimele 7 zile',
    'Changes during the day': 'Se schimbă în timpul zilei', 'Morning': 'Dimineața', 'Later': 'Mai târziu',
    'The snow is mostly stable. Take care on very steep and wind-loaded spots.': 'Zăpada este în general stabilă. Atenție în locurile foarte abrupte și cu zăpadă adusă de vânt.',
    'Stable in most places, weak on some steep slopes. Choose steep slopes carefully and cross them one at a time.': 'Stabilă în cele mai multe locuri, slabă pe unele pante abrupte. Alege cu grijă pantele abrupte și traversați-le pe rând.',
    'One person can be enough to set off an avalanche on many steep slopes. Avoid the slopes named in the bulletin.': 'O singură persoană poate declanșa o avalanșă pe multe pante abrupte. Evită versanții numiți în buletin.',
    'Avalanches are likely, some without any trigger. Keep to gentle ground, away from steep slopes above you.': 'Avalanșele sunt probabile, unele se produc spontan. Rămâi pe teren lin, departe de pantele abrupte de deasupra.',
    'Large avalanches come down by themselves. Stay out of the mountains.': 'Avalanșele mari se produc spontan. Nu merge pe munte.',
    'The bulletin text has been the same for several days, so parts of it may be out of date.': 'Textul buletinului a rămas la fel de câteva zile, deci unele părți pot fi depășite.',
    'Weak layer deep in the old snow': 'Strat slab adânc în zăpada veche', 'Gliding snow': 'Zăpadă alunecătoare', 'Rain on snow': 'Ploaie pe zăpadă', 'Cold after warm, or warm after cold': 'Frig după cald sau cald după frig',
    'First snowfall after a long cold spell': 'Prima ninsoare după un ger lung', 'Loose snow and wind': 'Zăpadă mobilă și vânt', 'Thin snow next to deep snow': 'Zăpadă puțină lângă zăpadă multă', 'Surface frost buried by snow': 'Chiciură acoperită de zăpadă', 'Graupel buried by snow': 'Măzăriche acoperită de zăpadă', 'Spring conditions': 'Condiții de primăvară',
    'Choose open cards': 'Alege cardurile deschise', 'Open cards': 'Carduri deschise', 'Open all': 'Deschide toate', 'Close all': 'Închide toate',
    'The ones you switch on are already open on every spot. You can still tap any card to open or close it.': 'Cele pornite sunt deja deschise la fiecare loc. Poți oricând apăsa pe un card ca să-l deschizi sau să-l închizi.',
    'The signs are for tomorrow.': 'Semnele sunt pentru mâine.', 'Best day': 'Cea mai bună zi', 'Good day': 'Zi bună', 'Be careful': 'Atenție', 'Avoid': 'De evitat', 'Checking conditions…': 'Verific condițiile…', 'Light wind': 'Vânt slab', 'Some wind': 'Vânt moderat', 'light wind': 'vânt slab',
    'Poor visibility most of the day': 'Vizibilitate slabă aproape toată ziua', 'Deep snow on the paths': 'Zăpadă mare pe poteci', 'No avalanche report here': 'Fără buletin de avalanșe aici', "Couldn't load the avalanche report": 'Buletinul de avalanșe nu s-a încărcat',
    'Same weather all day': 'Aceeași vreme toată ziua', 'No good weather window': 'Fără interval cu vreme bună', 'for the rest of today': 'pentru restul zilei', 'tomorrow': 'mâine', 'Since yesterday': 'Față de ieri', 'windier': 'vânt mai tare', 'less wind': 'vânt mai slab', 'about the same': 'cam la fel',
    'A guide, not a guarantee.': 'Orientativ, nu o garanție.', 'Weather now': 'Vremea acum', 'Dangers': 'Pericole', 'Nothing notable': 'Nimic deosebit', '1 road closed': '1 drum închis', '1 trip': '1 tură',
    'Above the treeline': 'Peste limita pădurii', 'Below the treeline': 'Sub limita pădurii', 'Open the SLF bulletin for the slopes and heights affected': 'Deschide buletinul SLF pentru versanții și altitudinile afectate', 'SLF bulletin': 'Buletinul SLF', 'Full bulletin': 'Buletinul complet',
    // tours
    'Start a tour': 'Începe o tură', 'Your tour': 'Tura ta', 'Getting sunset and forecast…': 'Caut apusul și prognoza…', 'Start': 'Plecare', 'Turn back by': 'Întoarcere la', 'Back home by': 'Înapoi până la', 'For tomorrow.': 'Pentru mâine.',
    'The return time is before the start.': 'Ora de revenire este înainte de plecare.', 'Share with someone at home': 'Trimite cuiva de acasă', 'Record this tour': 'Înregistrează tura', 'Already recording': 'Se înregistrează deja',
    'You choose who gets the plan; the app sends nothing by itself. While recording, keep the app open and the phone charged.': 'Tu alegi cine primește planul; aplicația nu trimite nimic singură. Cât înregistrezi, ține aplicația deschisă și telefonul încărcat.',
    'Plan copied. Paste it into a message.': 'Plan copiat. Lipește-l într-un mesaj.', 'That route link could not be read': 'Linkul traseului nu a putut fi citit', 'This device has no GPS': 'Dispozitivul nu are GPS', 'Recording. Keep the app open.': 'Se înregistrează. Ține aplicația deschisă.',
    'Location is blocked. Allow it in the browser settings.': 'Locația este blocată. Permite-o din setările browserului.', 'Waiting for GPS…': 'Aștept semnal GPS…', 'Weak GPS signal': 'Semnal GPS slab', 'Paused': 'Pauză', 'Time': 'Timp', 'Resume': 'Continuă', 'Pause': 'Pauză', 'Finish': 'Încheie',
    'Time to turn back': 'E timpul să te întorci', 'On my way': 'Mă întorc', 'Nothing recorded yet, so nothing was saved': 'Nu s-a înregistrat nimic, deci nu s-a salvat nimic', 'Continue': 'Continuă', 'Name this tour': 'Numele turei', 'Notes: snow, who you went with…': 'Notițe: zăpada, cu cine ai fost…',
    'Save to trip log': 'Salvează în jurnal', 'Keep recording': 'Continuă înregistrarea', 'Discard': 'Renunță la ea', 'Recording deleted': 'Înregistrare ștearsă', 'Finish tour': 'Încheie tura', 'Saved to your trip log': 'Salvat în jurnalul de ture',
    'Your recording is still here, paused': 'Înregistrarea e încă aici, în pauză', 'Recording continues': 'Înregistrarea continuă', 'Recorded tours': 'Ture înregistrate', 'Tour': 'Tură',
    // header, tabs, buttons
    'Saved': 'Salvate', 'Map': 'Hartă', 'Layers': 'Straturi', 'Me': 'Eu', 'Route': 'Traseu', 'Ski': 'Schi', 'Hike': 'Drumeție',
    'Peak, hut or village': 'Vârf, cabană, sat', 'Trails': 'Trasee', 'Snow and terrain': 'Zăpadă și relief', 'Settings': 'Setări', 'Offline': 'Fără semnal', 'Slope colours show one at a time.': 'Culorile pentru pante apar pe rând, nu împreună.', 'All dangers ›': 'Toate pericolele ›', 'Back': 'Înapoi', '‹ Back': '‹ Înapoi', 'Close': 'Închide', 'Open': 'Deschide', 'Call': 'Sună',
    'Save': 'Salvează', 'Delete': 'Șterge', 'Edit': 'Editează', 'Done': 'Gata', 'Start over': 'De la capăt', 'Undo': 'Anulează', 'Cancel': 'Renunță', 'Show': 'Arată', 'Dismiss': 'Ascunde',
    'Compare': 'Compară', 'Alerts': 'Alerte', 'Details ›': 'Detalii ›', 'Restore': 'Restaurează', 'Send to phone': 'Trimite pe telefon', 'Account': 'Cont', 'Sign in with Google': 'Conectează-te cu Google', 'Signing in…': 'Se conectează…', 'Sign out': 'Deconectare', 'Forecast at the top': 'Prognoza la vârf', 'Resize this panel': 'Redimensionează panoul', 'Drag to resize': 'Trage ca să redimensionezi', '3 days': '3 zile', '6 days': '6 zile', 'Snow forecast: next 24 hours, 3 days and 6 days': 'Zăpadă prognozată: următoarele 24 de ore, 3 zile și 6 zile', "A Google window has opened. Pick your account there. If you can't see it, look for it behind this window or in the taskbar.": 'S-a deschis o fereastră Google. Alege-ți contul acolo. Dacă nu o vezi, caut-o în spatele acestei ferestre sau în bara de activități.', 'Not signed in yet. Tap the Google button to sign in. Use the same Google account on your PC and phone to keep your spots, routes and trip notes the same on both.': 'Încă nu ești conectat. Apasă butonul Google ca să te conectezi. Folosește același cont Google pe PC și pe telefon ca locurile, traseele și notițele de tură să fie la fel pe ambele.', 'Synced with your account': 'Sincronizat cu contul tău', 'Synced: got your items from your account': 'Sincronizat: am adus elementele din contul tău', 'Updated from your other device': 'Actualizat de pe celălalt dispozitiv', 'Signed out. Your saved items stay on this device.': 'Te-ai deconectat. Elementele salvate rămân pe acest dispozitiv.', "Couldn't sign in just now. Try again in a minute.": 'Nu m-am putut conecta acum. Încearcă din nou peste un minut.', 'Your browser blocked the sign-in window. Allow pop-ups and try again.': 'Browserul a blocat fereastra de conectare. Permite ferestrele pop-up și încearcă din nou.', 'Send to your phone': 'Trimite pe telefon', 'Copy link': 'Copiază linkul', 'Share…': 'Distribuie…',
    'Point your phone camera at this code and open the link. Tura adds what is missing and keeps what is already there.': 'Îndreaptă camera telefonului spre cod și deschide linkul. Tura adaugă ce lipsește și păstrează ce există deja.',
    'Too much to fit in a QR code. Copy the link and send it to yourself (WhatsApp, email), then open it on the phone.': 'Prea mult pentru un cod QR. Copiază linkul, trimite-l ție (WhatsApp, email) și deschide-l pe telefon.', 'Save to file': 'Salvează în fișier', 'Backup': 'Copie de rezervă',
    '+ Draw': '+ Desenează', 'Load GPX': 'Încarcă GPX', 'GPX ↓': 'GPX ↓', 'Close route': 'Închide traseul', 'Out and back ⇄': 'Dus-întors ⇄', 'One way': 'Doar dus', 'Come back down the same way you went up': 'Coboară pe același drum pe care ai urcat', 'Follow trails': 'Urmează potecile', 'Show ▴': 'Arată ▴',
    'Name this route': 'Numele traseului', 'Name this spot': 'Numele locului', 'Folder': 'Dosar', 'Your notes': 'Notițele tale', 'Approach, parking, conditions': 'Acces, parcare, condiții',
    'Routes': 'Trasee', 'A–Z': 'A–Z', 'Nearest to map centre': 'Cele mai apropiate de centrul hărții', 'Nearest to me': 'Cele mai apropiate de mine', 'No folder': 'Fără dosar',
    // layers
    'Topo': 'Topo', 'Terrain': 'Relief', 'Satellite': 'Satelit', 'Marked hiking trails': 'Trasee marcate', 'Ski pistes and touring routes': 'Pârtii și trasee de tură',
    'Hill shading': 'Umbrire relief', 'Steep slopes (30°+)': 'Pante abrupte (30°+)', 'Dark mode': 'Mod întunecat', 'Language': 'Limba', 'Show on top': 'Afișează deasupra',
    // weather
    'Today, hour by hour': 'Azi, oră cu oră', 'Hour by hour': 'Oră cu oră', 'Next 7 days': 'Următoarele 7 zile', 'Now': 'Acum', 'Today': 'Azi', 'Tomorrow': 'Mâine', 'Yesterday': 'Ieri',
    'Temperature': 'Temperatură', 'Wind here': 'Vânt aici', 'Snow depth': 'Strat de zăpadă', 'Freezing level': 'Izoterma 0°', 'Visibility': 'Vizibilitate', 'Daylight': 'Lumină naturală',
    'Feels like': 'Resimțită', 'UV index': 'Indice UV', 'Rain or snow chance today': 'Șanse de precipitații azi', 'Rain': 'Ploaie', 'Snow': 'Ninsoare', 'Wind gusts': 'Rafale',
    'Clear': 'Senin', 'Mostly clear': 'Mai mult senin', 'Partly cloudy': 'Parțial noros', 'Cloudy': 'Noros', 'Fog': 'Ceață', 'Drizzle': 'Burniță', 'Showers': 'Averse',
    'Snow showers': 'Averse de ninsoare', 'Thunderstorm': 'Furtună', 'Saved copy': 'Copie salvată', 'Getting the new forecast…': 'Aduc prognoza nouă…', "Couldn't get everything new": 'Nu s-a putut actualiza tot', "The forecast didn't load": 'Prognoza nu s-a încărcat', 'last one': 'ultima', 'Try again': 'Încearcă din nou', 'Updated just now': 'Actualizat acum',
    'Compare forecasts': 'Compară prognozele', 'Models agree': 'Modelele sunt de acord', 'Models disagree': 'Modelele nu sunt de acord',
    'European': 'European', 'German': 'German', 'American': 'American', 'French': 'Francez',
    'The models agree fairly well, so this forecast is quite reliable.': 'Modelele sunt destul de apropiate, deci prognoza e de încredere.',
    // avalanche
    'Avalanche': 'Avalanșe', 'Low': 'Redus', 'Moderate': 'Moderat', 'Considerable': 'Însemnat', 'High': 'Ridicat', 'Very high': 'Foarte ridicat', 'No rating': 'Fără nivel',
    'Snowpack': 'Strat de zăpadă', 'How often': 'Cât de des', 'Size': 'Mărime', 'Weak': 'Slab', 'Very weak': 'Foarte slab', 'Fair': 'Mediu', 'Good': 'Bun',
    'Isolated': 'Izolat', 'Some slopes': 'Unele pante', 'Many slopes': 'Multe pante', 'Small': 'Mică', 'Medium': 'Medie', 'Large': 'Mare', 'Very large': 'Foarte mare', 'Extreme': 'Extremă',
    'All aspects': 'Toate expozițiile', 'All heights': 'Toate altitudinile', 'Full bulletin text': 'Textul complet al buletinului', 'No bulletin here': 'Fără buletin aici',
    'Wet snow': 'Zăpadă umedă', 'Wind slabs': 'Plăci de vânt', 'New snow': 'Zăpadă proaspătă', 'Weak layers': 'Straturi slabe', 'Gliding snow': 'Alunecare de zăpadă', 'Cornices': 'Cornișe',
    'Decreasing tomorrow': 'În scădere mâine', 'Increasing tomorrow': 'În creștere mâine',
    'Steady tomorrow': 'Stabil mâine', 'Rising tomorrow': 'În creștere mâine', 'Easing tomorrow': 'În scădere mâine', 'Meteo Romania bulletin (PDF)': 'Buletin Meteo România (PDF)',
    // best day, access, trips
    'Best day this week': 'Cea mai bună zi din săptămână', 'Access': 'Acces', 'Drive there': 'Condu până acolo', 'Nearest hut': 'Cea mai apropiată cabană', 'Nearest parking': 'Cea mai apropiată parcare',
    'Emergency': 'Urgență', 'Salvamont': 'Salvamont', 'Mountain rescue · 0725 826 668': 'Salvamont · 0725 826 668', 'Live road reports': 'Rapoarte live de pe drum',
    'Closures, snow, accidents reported by drivers · Waze': 'Închideri, zăpadă, accidente raportate de șoferi · Waze', 'Traffic and closed roads': 'Trafic și drumuri închise',
    'Live traffic map around here · Google Maps': 'Harta traficului în zonă · Google Maps', 'Infotrafic news': 'Știri Infotrafic', 'Trip log': 'Jurnal de ture', '+ Log a trip': '+ Adaugă o tură',
    'No trips yet.': 'Nicio tură încă.', 'Save trip': 'Salvează tura', 'Webcams near here ›': 'Camere web în zonă ›', 'Snow depth map ›': 'Harta stratului de zăpadă ›',
    // ski day
    'Ski day': 'Zi de tură', 'Snow quality': 'Calitatea zăpezii', 'New snow, cm a day': 'Zăpadă nouă, cm pe zi', 'Overnight refreeze': 'Înghețul din timpul nopții', 'Timing': 'Program',
    'Wind-loaded slopes': 'Pante încărcate de vânt', 'Sun on the slopes': 'Soare pe pante', 'Avalanche trend': 'Tendința avalanșelor', 'Take with you': 'Ia cu tine', 'Pack for today': 'De luat azi',
    'Fallback: nearest ski area': 'Variantă: cea mai apropiată pârtie', 'Webcams ›': 'Camere web ›', 'Slopes open? ›': 'Pârtii deschise? ›', 'Hour · speed · from · feels like': 'Ora · viteză · din · resimțită',
    'When each face is in the sun today': 'Când e fiecare versant la soare azi', 'Froze last night': 'A înghețat azi-noapte', 'No freeze last night': 'Nu a înghețat azi-noapte',
    'Powder': 'Zăpadă pufoasă', 'Wind-packed': 'Tasată de vânt', 'Rain crust': 'Crustă de ploaie', 'Wet and heavy': 'Umedă și grea', 'Morning crust': 'Crustă de dimineață',
    'Spring snow (corn)': 'Zăpadă de primăvară', 'Wet, no refreeze': 'Umedă, fără îngheț', 'A little fresh snow': 'Puțină zăpadă proaspătă', 'Old, firm snow': 'Zăpadă veche, tare',
    'None obvious': 'Niciuna evidentă', 'Sunny': 'Însorit', 'Sun through cloud': 'Soare printre nori', 'Overcast, little direct sun': 'Înnorat, puțin soare direct', 'in shade all day': 'la umbră toată ziua',
    'Transceiver, shovel, probe': 'Detector, lopată, sondă', 'Ski crampons': 'Harșeisen', 'Crampons and ice axe for steep parts': 'Colțari și piolet pentru porțiunile abrupte',
    'Goggles (flat light)': 'Ochelari de schi (lumină plată)', 'Sun cream and sunglasses': 'Cremă și ochelari de soare', 'Head torch (short day)': 'Frontală (zi scurtă)', 'Airbag if you have one': 'Rucsac airbag, dacă ai',
    // dangers
    'Dangers for ski touring': 'Pericole pentru tura de schi', 'Dangers for hikers': 'Pericole pentru drumeție', 'Official weather warnings (Meteo Romania) ›': 'Avertizări oficiale (Meteo România) ›',
    'Nothing notable in the next 12 hours.': 'Nimic deosebit în următoarele 12 ore.', 'Recent bear news near here ›': 'Știri recente despre urși în zonă ›', 'Whiteout likely': 'Probabil vizibilitate zero',
    'Cornices on the ridges': 'Cornișe pe creste', 'Avalanche danger rising tomorrow': 'Pericolul de avalanșă crește mâine', 'Ice possible on the path': 'Posibil gheață pe potecă', 'A wet day': 'O zi ploioasă',
    'Hard, icy snow in the morning': 'Zăpadă tare, înghețată dimineața', 'Wet snow, no overnight freeze': 'Zăpadă umedă, fără îngheț peste noapte', 'Thunderstorms tomorrow': 'Furtuni mâine',
    'No avalanche bulletin for this area': 'Nu există buletin nivologic pentru zona aceasta', 'You have to judge the snowpack yourself.': 'Trebuie să evaluezi singur stratul de zăpadă.',
    'Hard going on ridges. New wind slabs are forming.': 'Greu pe creste. Se formează plăci de vânt noi.', 'Hard going on ridges and summits.': 'Greu pe creste și vârfuri.',
    'Be off ridges and summits before then.': 'Coboară de pe creste și vârfuri înainte de atunci.', 'Recent strong wind built overhangs. Stay well back from ridge edges.': 'Vântul puternic a format cornișe. Stai departe de marginea crestei.',
    'Rocks and dwarf pine just under the surface, especially on the way down.': 'Pietre și jnepeni chiar sub zăpadă, mai ales la coborâre.',
    'Careful on steep slopes in the aspects and heights named in the bulletin.': 'Atenție pe pantele abrupte cu expozițiile și altitudinile din buletin.',
    'The wind of the last 48 hours loaded these faces. Watch for cracks and hollow sounds.': 'Vântul din ultimele 48 de ore a încărcat acești versanți. Atenție la fisuri și sunete de gol.',
    'The wind of the last 48 hours dropped snow on these faces. Slabs are most likely there.': 'Vântul din ultimele 48 de ore a depus zăpadă pe acești versanți. Acolo sunt cele mai probabile plăci.',
    'Too little wind in the last 48 hours to move much snow.': 'Prea puțin vânt în ultimele 48 de ore pentru a muta zăpada.',
    'Markings can be buried. Winter boots, gaiters, maybe spikes or snowshoes.': 'Marcajele pot fi acoperite. Bocanci de iarnă, parazăpezi, poate microcolțari sau rachete.',
    'Easy to lose the path. Keep to the markings.': 'Poteca se pierde ușor. Ține-te de marcaje.', 'Exposed ridges are dangerous in this wind.': 'Crestele expuse sunt periculoase pe vântul acesta.',
    // route
    'Distance': 'Distanță', 'Up': 'Urcare', 'Down': 'Coborâre', 'Hiking time ≈': 'Timp de mers ≈', 'Ski tour time ≈': 'Timp de tură ≈', 'Steepest': 'Cea mai abruptă', 'Highest point': 'Punctul cel mai înalt',
    'Move along the profile to see it on the map': 'Mergi de-a lungul profilului ca să vezi pe hartă', 'Full conditions at the top ›': 'Condițiile complete în vârf ›',
    'Getting heights…': 'Se încarcă altitudinile…', 'Getting conditions for this route…': 'Se încarcă condițiile traseului…', 'Empty route': 'Traseu gol', 'Route saved': 'Traseu salvat', 'Route deleted': 'Traseu șters',
    'Click or tap the map to add points. Drag a point to move it, right-click it to remove it.': 'Apasă pe hartă ca să adaugi puncte. Trage un punct ca să-l muți, click dreapta ca să-l ștergi.',
    'Trail loaded as a route. Press Save to keep it.': 'Poteca a fost încărcată ca traseu. Apasă Salvează ca s-o păstrezi.', 'Looking for a marked trail here…': 'Caut o potecă marcată aici…',
    // misc
    'Removed from saved': 'Șters din salvate', 'Link copied': 'Link copiat', 'Could not get your location': 'Nu am putut afla locația ta', 'New version of Tura · tap to refresh': 'Versiune nouă Tura · apasă pentru reîncărcare',
    'light wind': 'vânt slab', 'moderate wind': 'vânt moderat', 'strong wind': 'vânt puternic', 'stormy wind': 'vânt de furtună',
    'good visibility': 'vizibilitate bună', 'limited visibility': 'vizibilitate redusă', 'poor visibility': 'vizibilitate slabă',
    'Wind at ridge height, km/h': 'Vânt pe creastă, km/h', 'Drive there · tap “Me” for the time': 'Condu până acolo · apasă „Eu” pentru durată',
    'No known seasonal closures': 'Fără închideri sezoniere cunoscute', 'check before you go': 'verifică înainte de plecare',
    'Webcams near here': 'Camere web în zonă', 'Live pictures from huts, resorts and villages': 'Imagini live de la cabane, stațiuni și sate', 'Snow depth map': 'Harta stratului de zăpadă',
    'Snow cover around this spot': 'Stratul de zăpadă din jurul locului', 'Closed national roads and winter restrictions (Poliția Română via Digi24)': 'Drumuri naționale închise și restricții de iarnă (Poliția Română prin Digi24)',
    'No routes yet. Draw one on the map or load a GPX file.': 'Niciun traseu încă. Desenează unul pe hartă sau încarcă un fișier GPX.',
    'Save a backup file to keep a copy of your spots, routes and trips, or send them to your phone without an account.': 'Salvează o copie a locurilor, traseelor și turelor într-un fișier, sau trimite-le pe telefon fără cont.',
    'Nearest hut': 'Cea mai apropiată cabană', 'Mountain hut': 'Cabană', 'Parking': 'Parcare', 'Salvamont post': 'Punct Salvamont',
    "Couldn't get heights just now. Try again in a minute.": 'Nu am putut încărca altitudinile acum. Încearcă din nou peste un minut.',
    'No places found': 'Niciun loc găsit', 'Search needs an internet connection': 'Căutarea are nevoie de internet', 'Unnamed spot': 'Loc fără nume', 'Hide panel': 'Ascunde panoul', 'Show panel': 'Arată panoul'
  };
  const DAYS = { Mon: 'Lun', Tue: 'Mar', Wed: 'Mie', Thu: 'Joi', Fri: 'Vin', Sat: 'Sâm', Sun: 'Dum', Monday: 'luni', Tuesday: 'marți', Wednesday: 'miercuri', Thursday: 'joi', Friday: 'vineri', Saturday: 'sâmbătă', Sunday: 'duminică' };
  const DIR = { N: 'N', NE: 'NE', E: 'E', SE: 'SE', S: 'S', SW: 'SV', W: 'V', NW: 'NV' };
  // Patterns for text with numbers or names in it.
  const TURN = (w) => {
    const g = w.match(/^gusts reach (\d+) km\/h$/);
    return g ? `rafalele ajung la ${g[1]} km/h` : { 'two hours before dark': 'cu două ore înainte de întuneric', 'the snow turns wet in the sun': 'zăpada se înmoaie la soare', 'heavy snowfall starts': 'începe ninsoarea puternică', 'thunderstorms are forecast': 'se anunță furtuni' }[w] || w;
  };
  const agoRo = (t) => { // "3 hours ago" -> "acum 3 ore"
    const m = t.match(/^(\d+) (min|hour|day)s? ago$/); if (!m) return t === 'just now' ? 'chiar acum' : t;
    const n = +m[1], w = { min: ['min', 'min'], hour: ['oră', 'ore'], day: ['zi', 'zile'] }[m[2]];
    return `acum ${n === 1 && m[2] !== 'min' ? 'o' : n} ${n === 1 ? w[0] : (n >= 20 && m[2] !== 'min' ? 'de ' : '') + w[1]}`;
  };
  const PAT = [
    [/^(Low|Moderate|Considerable|High|Very high) avalanche danger \((\d)\)$/, (m, l, n) => `Pericol de avalanșă ${RO[l].toLowerCase()} (${n})`],
    [/^avalanche danger (up|down) from (\d) to (\d)$/, (m, d, x, y) => `pericolul de avalanșă a ${d === 'up' ? 'crescut' : 'scăzut'} de la ${x} la ${y}`],
    [/^Thunderstorms from (\S+)$/, (m, h) => `Furtuni de la ${h}`], [/^Heavy snowfall, (\d+) cm$/, (m, n) => `Ninsoare puternică, ${n} cm`], [/^Heavy rain, (\d+) mm$/, (m, n) => `Ploaie puternică, ${n} mm`],
    [/^(\d+) cm of fresh snow, not settled yet$/, (m, n) => `${n} cm de zăpadă proaspătă, încă neașezată`], [/^Very cold, down to (-?\d+)°$/, (m, n) => `Foarte frig, până la ${n}°`],
    [/^Best weather (\S+)$/, (m, h) => `Vremea cea mai bună ${h}`], [/^gusts (\d+) km\/h$/, (m, n) => `rafale ${n} km/h`], [/^(\d+) cm new snow$/, (m, n) => `${n} cm zăpadă nouă`],
    [/^(\d+)° (warmer|colder)$/, (m, n, d) => `cu ${n}° mai ${d === 'warmer' ? 'cald' : 'frig'}`], [/^(\d+) roads closed$/, (m, n) => `${n} drumuri închise`], [/^(\d+) to know about$/, (m, n) => `${n} de știut`], [/^(\d+) trips$/, (m, n) => `${n} ture`],
    [/^Turn back by (\S+): (.+)\.$/, (m, h, w) => `Întoarce-te la ${h}: ${TURN(w)}.`], [/^Turn back by (\S+)$/, (m, h) => `Întoarce-te la ${h}`], [/^Not a good time to be up there: (.+)\.$/, (m, w) => `Nu e un moment bun acolo sus: ${TURN(w)}.`],
    [/^Turn back because thunderstorms are forecast\.$/, () => 'Întoarce-te: se anunță furtuni.'], [/^That is after dark\. Sunset is at (\S+)\.$/, (m, h) => `Asta e după lăsarea întunericului. Apusul e la ${h}.`],
    [/^(\d+) m up$/, (m, n) => `${n} m urcare`],
    [/^since (\d\d:\d\d)$/, (m, h) => `de la ${h}`], [/^in (\d+ min|\d+ h \d+)$/, (m, h) => `peste ${h}`],
    [/^([\d.]+) km · top (\d+) m$/, (m, k, h) => `${k} km · vârf ${h} m`],
    [/^Signed in as (\S+)\. Spots, routes and trip notes sync to your other devices( \(syncing…\))?\. ?Trip photos stay on this device\.$/, (m, e, sy) => `Conectat ca ${e}. Locurile, traseele și notițele de tură se sincronizează pe celelalte dispozitive${sy ? ' (se sincronizează…)' : ''}. Pozele rămân pe acest dispozitiv.`],
    [/^Signed in as (\S+)\. Sync is having trouble, it will retry\.$/, (m, e) => `Conectat ca ${e}. Sincronizarea are probleme, reîncearcă singură.`],
    [/^(Mon|Tue|Wed|Thu|Fri|Sat|Sun)$/, (m, d) => DAYS[d]],
    [/^(Low|Moderate|Considerable|High|Very high) avalanche danger$/, (m, l) => `Pericol de avalanșă ${RO[l].toLowerCase()}`],
    [/^(\d+) cm in three days on an older base\.$/, (m, n) => `${n} cm în trei zile peste un strat mai vechi.`],
    [/^(\d+) cm in three days, cold and little wind since\.$/, (m, n) => `${n} cm în trei zile, de atunci frig și vânt slab.`],
    [/^Only (\d+) cm in the last week\.$/, (m, n) => `Doar ${n} cm în ultima săptămână.`], [/^No new snow for a week\.$/, () => 'Fără zăpadă nouă de o săptămână.'],
    [/^valid until (\w+)[\s,]+(\d\d:\d\d)$/, (m, d, t) => `valabil până ${DAYS[d] || d} ${t}`],
    [/^published (\w+)[\s,]+(\d\d:\d\d)$/, (m, d, t) => `publicat ${DAYS[d] || d} ${t}`],
    [/^(Low|Moderate|Considerable|High|Very high) (below|above) (\d+) m$/, (m, l, w, n) => `${RO[l]} ${w === 'below' ? 'sub' : 'peste'} ${n} m`], [/^(Low|Moderate|Considerable|High|Very high) (\d+–\d+ m)$/, (m, l, r) => `${RO[l]} ${r}`],
    [/^On this route: (.+)$/, (m, l) => `Pe acest traseu: ${l.split(', ').map((x) => (RO[x[0].toUpperCase() + x.slice(1)] || x).toLowerCase()).join(', ')}`],
    [/^Careful: (\d+) m of this route is steeper than 30° with danger (\d)\.$/, (m, n, d) => `Atenție: ${n} m din acest traseu au peste 30°, cu pericol ${d}.`],
    [/^Weather stations, (\d+) (\w+) (\S+)$/, (m, d, mo, h) => `Stații meteo, ${d} ${{ Jan: 'ian.', Feb: 'feb.', Mar: 'mar.', Apr: 'apr.', May: 'mai', Jun: 'iun.', Jul: 'iul.', Aug: 'aug.', Sep: 'sep.', Oct: 'oct.', Nov: 'nov.', Dec: 'dec.' }[mo]} ${h}`],
    [/^What level (\d) means$/, (m, n) => `Ce înseamnă nivelul ${n}`],
    [/^(.+): likely closed now$/, (m, r) => `${r}: probabil închis acum`],
    [/^Why (\w+): (.+)\. Scored from wind, precipitation, sunshine and avalanche level\.$/, (m, d, w) => `De ce ${d === 'today' ? 'azi' : DAYS[d] || d}: ${w.split(', ').map((x) => WHY[x] || x).join(', ')}. Scor din vânt, precipitații, soare și nivelul de avalanșă.`],
    [/^(\d+) (min|h|d) ago$/, (m, n, u) => `acum ${n} ${u === 'd' ? (n === '1' ? 'zi' : 'zile') : u}`],
    [/^Updated (\d+) (min|h) ago$/, (m, n, u) => `Actualizat acum ${n} ${u === 'min' ? 'min' : 'h'}`],
    [/^Above (\d+) m$/, (m, n) => `Peste ${n} m`], [/^Below (\d+) m$/, (m, n) => `Sub ${n} m`],
    [/^Wind at ~(\d+) m$/, (m, n) => `Vânt la ~${n} m`], [/^Snow line ≈$/, () => 'Limita zăpezii ≈'], [/^Clouds from ≈$/, () => 'Nori de la ≈'],
    [/^New snow 24 h$/, () => 'Zăpadă nouă 24 h'], [/^Wind, gusts (\d+)$/, (m, n) => `Vânt, rafale ${n}`],
    [/^(.+), gusts (\d+)$/, (m, w, n) => `${RO[w] || w}, rafale ${n}`],
    [/^Daylight (\d\d:\d\d)–(\d\d:\d\d)$/, (m, a, b) => `Lumină ${a}–${b}`],
    [/^(\d+) cm last 7 days$/, (m, n) => `${n} cm în ultimele 7 zile`],
    [/^(\d+) cm last 3 days · (\d+) cm coming in 3 days$/, (m, a, b) => `${a} cm în ultimele 3 zile · ${b} cm în următoarele 3`],
    [/^Start (\d\d:\d\d) · turn back (\d\d:\d\d)$/, (m, a, b) => `Pornire ${a} · întoarcere ${b}`],
    [/^Turn back because two hours before dark\.$/, () => 'Întoarce-te cu două ore înainte de întuneric.'],
    [/^Turn back because gusts reach (\d+) km\/h\.$/, (m, n) => `Întoarce-te: rafalele ajung la ${n} km/h.`],
    [/^Turn back because the snow turns wet in the sun\.$/, () => 'Întoarce-te: zăpada se înmoaie la soare.'],
    [/^Turn back because heavy snowfall starts\.$/, () => 'Întoarce-te: începe ninsoarea puternică.'],
    [/^(Strong|Moderate|Light), up to (\d+)$/, (m, a, n) => `${{ Strong: 'Puternic', Moderate: 'Moderat', Light: 'Slab' }[a]}, până la ${n}`],
    [/^Strong wind on ridges, up to (\d+) km\/h$/, (m, n) => `Vânt puternic pe creste, până la ${n} km/h`],
    [/^(\d+) cm of new snow moved by gusts up to (\d+) km\/h\. Expect slabs and bare ridges\.$/, (m, c, g) => `${c} cm de zăpadă nouă mutați de rafale de până la ${g} km/h. Așteaptă-te la plăci și creste golașe.`], [/^Extra warm layer \(feels like (.+)\)$/, (m, t) => `Un strat cald în plus (se simt ${t})`],
    [/^Named in today's report: (.+)$/, (m, l) => `Numit în buletinul de azi: ${l.split(', ').map((x) => (RO[x[0].toUpperCase() + x.slice(1)] || x).toLowerCase()).join(', ')}`],
    [/^level (\d)$/, (m, n) => `nivel ${n}`],
    [/^Reported: (.+)$/, (m, l) => `Raportat: ${l === 'Avalanche' ? 'Avalanșă' : RO[l] || l}`],
    [/^([\d.]+) km away$/, (m, n) => `la ${n} km`],
    [/^(Seen|seen) (.+)$/, (m, a, t) => `${a === 'Seen' ? 'Văzut' : 'văzut'} ${agoRo(t)}`],
    [/^Confirmed by 1 person, (.+)$/, (m, t) => `Confirmat de o persoană, ${agoRo(t)}`],
    [/^Confirmed by (\d+) people, last (.+)$/, (m, n, t) => `Confirmat de ${n} persoane, ultima dată ${agoRo(t)}`],
    [/^Sun (\d+)° high in the (.+)$/, (m, a, d) => `Soare la ${a}°, spre ${{ north: 'nord', 'north-east': 'nord-est', east: 'est', 'south-east': 'sud-est', south: 'sud', 'south-west': 'sud-vest', west: 'vest', 'north-west': 'nord-vest' }[d]}`],
    [/^Strong gusts up to (\d+) km\/h$/, (m, n) => `Rafale puternice de până la ${n} km/h`], [/^Storm gusts up to (\d+) km\/h$/, (m, n) => `Rafale de furtună de până la ${n} km/h`],
    [/^Thunderstorm expected around (\d\d:\d\d)$/, (m, t) => `Furtună așteptată în jurul orei ${t}`],
    [/^Fresh wind slabs on (.+) slopes$/, (m, d) => `Plăci de vânt noi pe versanții ${d.split(', ').map((x) => DIR[x] || x).join(', ')}`],
    [/^Avalanche danger (\d): (.+)$/, (m, n, w) => `Pericol de avalanșă ${n}: ${(RO[w.replace(/^./, (c) => c.toUpperCase())] || w).toLowerCase()}`],
    [/^Thin snow cover, about (\d+) cm$/, (m, n) => `Strat subțire de zăpadă, cam ${n} cm`],
    [/^Snow on the ground, about (\d+) cm$/, (m, n) => `Zăpadă pe jos, cam ${n} cm`],
    [/^Feels like (-?\d+)°$/, (m, n) => `Resimțită ${n}°`], [/^Freezing above about (\d+) m\.$/, (m, n) => `Îngheț peste aproximativ ${n} m.`],
    [/^Dark in (.+)$/, (m, t) => `Se întunecă în ${t}`], [/^Sunset at (\d\d:\d\d)\. Have a head torch\.$/, (m, t) => `Apusul la ${t}. Ia frontala.`],
    [/^Last night: (.+) · Tonight: (.+)$/, (m, a, b) => `Azi-noapte: ${fz(a)} · Diseară: ${fz(b)}`],
    [/^Level (\d), (.+)$/, (m, n, t) => `Nivel ${n}, ${trend(t)}`], [/^(Up|Down) from (\d) to (\d), (.+)$/, (m, u, a, b, t) => `${u === 'Up' ? 'Crește' : 'Scade'} de la ${a} la ${b}, ${trend(t)}`],
    [/^(\d+) km away in a straight line$/, (m, n) => `La ${n} km în linie dreaptă`],
    [/^Bear country · (.+) activity this month$/, (m, l) => `Zonă cu urși · activitate ${{ low: 'redusă', medium: 'medie', raised: 'crescută', high: 'ridicată' }[l] || l} luna aceasta`],
    [/^Steepest · (\d+) m over 30°$/, (m, n) => `Cea mai abruptă · ${n} m peste 30°`], [/^(.+) at the top$/, (m, w) => `${RO[w] || w} în vârf`],
    [/^new snow 24 h$/, () => 'zăpadă nouă 24 h'], [/^snow depth$/, () => 'strat de zăpadă'], [/^wind (N|NE|E|SE|S|SW|W|NW)$/, (m, d) => `vânt ${DIR[d]}`]
  ];
  const WHY = { 'storm gusts': 'rafale de furtună', 'strong gusts': 'rafale puternice', gusty: 'vânt în rafale', 'likely rain/snow': 'probabil precipitații', fog: 'ceață', thunderstorms: 'furtuni', sunny: 'însorit', 'calm and dry': 'calm și uscat', 'fresh snow from the day before': 'zăpadă proaspătă din ziua dinainte', 'fresh snow on the path': 'zăpadă proaspătă pe potecă' };
  const fz = (t) => t.replace('froze hard', 'îngheț puternic').replace('light freeze', 'îngheț slab').replace('no freeze', 'fără îngheț');
  const trend = (t) => ({ 'rising tomorrow': 'crește mâine', 'easing tomorrow': 'scade mâine', 'steady tomorrow': 'stabil mâine', 'no trend given': 'fără tendință' }[t] || t);

  const done = new WeakMap();   // what was written into each node, so a Romanian word is never read as an English one ("Slab")
  function one(p) {
    if (RO[p]) return RO[p];
    for (const [re, fn] of PAT) { const m = p.match(re); if (m) return fn(...m); }
    const n = p.match(/^Nearest hut$/); return n ? RO[p] : p;
  }
  function tr(s) {
    const k = s.trim(); if (!k) return null;
    if (RO[k]) return s.replace(k, RO[k]);
    for (const [re, fn] of PAT) { const m = k.match(re); if (m) return s.replace(k, fn(...m)); }
    // Text made of parts ("Rodnei · 2303 m · Saved"): translate each part.
    if (k.includes(' · ')) {
      let changed = false;
      const out = k.split(' · ').map((p) => { const t = one(p); if (t !== p) changed = true; return t; }).join(' · ');
      if (changed) return s.replace(k, out);
    }
    return null;
  }
  let on = false, busy = false;
  const ATTRS = ['placeholder', 'title', 'aria-label'];
  function walk(root) {
    if (!on || busy) return; busy = true;
    try {
      const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, { acceptNode: (n) => (n.parentElement && /^(SCRIPT|STYLE|TEXTAREA)$/.test(n.parentElement.tagName)) || n.parentElement.closest('.avyMore, .leaflet-control-attribution, [translate=no]') ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT });
      for (let n = w.nextNode(); n; n = w.nextNode()) { if (done.get(n) === n.nodeValue) continue; const t = tr(n.nodeValue); if (t && t !== n.nodeValue) { done.set(n, t); n.nodeValue = t; } }
      (root.querySelectorAll ? [root, ...root.querySelectorAll('[placeholder],[title],[aria-label]')] : []).forEach((e) => ATTRS.forEach((a) => {
        const v = e.getAttribute(a); if (!v) return; const t = tr(v); if (t && t !== v) { e.dataset['en' + a.replace('-', '')] = v; e.setAttribute(a, t); }
      }));
    } finally { busy = false; }
  }
  const mo = new MutationObserver((list) => {
    if (!on || busy) return;
    const roots = new Set();
    list.forEach((m) => { if (m.type === 'characterData') roots.add(m.target.parentElement); else m.addedNodes.forEach((n) => roots.add(n.nodeType === 3 ? n.parentElement : n)); });
    roots.forEach((r) => r && r.isConnected && walk(r));
  });
  function set(v, picked = true) {
    on = v; if (picked) localStorage.setItem(KEY, v ? 'ro' : 'en'); document.documentElement.lang = v ? 'ro' : 'en';
    if (v) { walk(document.body); mo.observe(document.body, { childList: true, subtree: true, characterData: true }); }
    else location.reload();   // simplest way back to the original English
  }

  // Language switch in the Layers panel.
  const row = T.el('div', 'ovRow langRow'); row.append(T.el('span', '', 'Language'));
  const seg = T.el('div', 'langSeg');
  [['en', 'English'], ['ro', 'Română']].forEach(([k, lab]) => { const b = T.el('button', '', lab); b.type = 'button'; b.dataset.k = k; b.onclick = () => { if ((k === 'ro') !== on) set(k === 'ro'); paint(); }; seg.append(b); });
  const paint = () => seg.querySelectorAll('button').forEach((b) => b.classList.toggle('on', (b.dataset.k === 'ro') === on));
  row.append(seg);
  const add = () => { T.layerSlots.settings.append(row); paint(); };
  add(); new MutationObserver(() => { if (!T.layerPanel.contains(row)) add(); }).observe(T.layerPanel, { childList: true });
  // Your own choice first, otherwise the language of the link that brought you here.
  const own = localStorage.getItem(KEY);
  if ((own || localStorage.getItem('tura.lang.link')) === 'ro') set(true, !!own);
  paint();
  window.TuraLang = { set, on: () => on };
})();
