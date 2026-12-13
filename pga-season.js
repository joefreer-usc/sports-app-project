/* PGA TOUR's announced 2027 tournament weeks, through the TOUR Championship.
   Keep week dates separate from the playing dates on individual event pages. */
const PGA_2027_SOURCE = "https://www.pgatour.com/article/news/latest/2026/08/26/pga-tour-announces-2027-schedule-through-tour-championship";
const PGA_SAWGRASS_GUIDE = "https://tpc.com/sawgrass/wp-content/uploads/sites/51/2025/07/207-b6d2408d1fcfca6d19523f5606ff2498_2025_PS_Yardage_Guide.pdf";
const PGA_SAWGRASS_CARD = "https://tpc.com/sawgrass/wp-content/uploads/sites/51/2025/01/TPC_Sawgrass-Scorecard.pdf";
const PGA_PEBBLE_CARD = "https://www.pebblebeach.com/content/uploads/PebbleBeach-Scorecard.pdf";
const PGA_COURSE_DETAILS = {
  "TPC Sawgrass · THE PLAYERS Stadium Course": {
    logo: "https://static.wixstatic.com/media/716916_0f6573554e13480f8a3409761f5e6df1~mv2.png/v1/crop/x_88,y_88,w_325,h_325/fill/w_150,h_150,al_c,q_85/TPCSawgrass.png",
    logoName: "TPC Sawgrass", website:"https://tpc.com/sawgrass/the-players-stadium-course/",
    guide:PGA_SAWGRASS_GUIDE, scorecard:PGA_SAWGRASS_CARD, tees:"THE PLAYERS tees",
    pars:[4,5,3,4,4,4,4,3,5,4,5,4,3,4,4,5,3,4],
    yards:[424,555,182,387,469,413,450,236,601,419,573,365,183,485,470,537,141,462],
    routing:[8,9], firstHolePage:11, feature:17,
    history:{17:{year:2025, average:3.111},18:{year:2025, average:4.258}}
  },
  "Pebble Beach Golf Links": {
    logo:"https://www.pebblebeach.com/content/uploads/logo_pb-golf-links.png",
    logoName:"Pebble Beach Golf Links", website:"https://www.pebblebeach.com/golf/pebble-beach-golf-links/",
    scorecard:PGA_PEBBLE_CARD, guide:PGA_PEBBLE_CARD, tees:"Blue tees", feature:7,
    pars:[4,5,4,4,3,5,3,4,4,4,4,3,4,5,4,4,3,5],
    yards:[378,509,397,333,189,498,107,416,483,444,370,202,401,559,393,400,182,541]
  },
  "Spyglass Hill Golf Course": {logo:"https://www.pebblebeach.com/content/uploads/logo_spyglass-hill.png",logoName:"Spyglass Hill Golf Course",website:"https://www.pebblebeach.com/golf/spyglass-hill-golf-course/",guide:"https://www.pebblebeach.com/content/uploads/Spyglass-Hill-Scorecard.pdf"},
  "PGA WEST · Pete Dye Stadium Course": {
    logo:"https://www.palmspringsgolftrail.com/wp-content/uploads/2023/07/PGA-West-Logo-Transparent-1200x800.png",logoName:"PGA WEST", website:"https://www.pgawest.com/golf",
    scorecard:"https://www.pgawest.com/Files/Library/SCORECARD-STADIUM-COURSE.PDF", guide:"https://www.pgawest.com/Files/Library/SCORECARD-STADIUM-COURSE.PDF",
    tees:"Black tees", feature:17,
    pars:[4,4,4,3,5,3,4,5,4,4,5,4,3,4,4,5,3,4],
    yards:[445,371,471,192,535,255,346,559,452,416,617,363,214,389,468,600,168,439]
  },
  "PGA WEST · Nicklaus Tournament Course": {logo:"https://www.palmspringsgolftrail.com/wp-content/uploads/2023/07/PGA-West-Logo-Transparent-1200x800.png",logoName:"PGA WEST", website:"https://www.pgawest.com/golf"},
  "Torrey Pines Golf Course · South": {
    guide:"https://www.sandiego.gov/sites/default/files/torreyscorecardsouth_1.pdf",
    website:"https://www.sandiego.gov/park-and-recreation/golf/torreypines/course/south",
    tees:"Black tees", feature:18,
    pars:[4,4,3,4,4,5,4,3,5,4,3,4,5,4,4,3,4,5],
    yards:[451,389,201,490,454,564,462,177,615,454,225,505,621,437,517,227,443,570]
  },
  "Torrey Pines Golf Course · North": {
    guide:"https://www.sandiego.gov/sites/default/files/torreyscorecardnorth_0.pdf",
    website:"https://www.sandiego.gov/park-and-recreation/golf/torreypines/course/north",
    tees:"Black tees", feature:15,
    pars:[4,4,3,4,5,4,4,3,5,5,4,3,4,4,3,4,5,4],
    yards:[421,495,241,479,525,416,322,214,556,536,339,203,459,451,202,393,520,486]
  },
  "TPC Scottsdale · Stadium Course": {website:"https://tpc.com/scottsdale/stadium-course-scorecard/"},
  "Arnold Palmer’s Bay Hill Club & Lodge": {logo:"https://static.wixstatic.com/media/716916_2a4549e4e5ea47bab59391c3e02c895d~mv2.jpg",logoName:"Bay Hill"},
  "St Andrews Links · Old Course": {logo:"https://static.wixstatic.com/media/716916_c8874e1f346643b1ba1b4bf401865fa9~mv2.png",logoName:"St Andrews Links Old Course"}
};
const PGA_2027_EVENTS = [
  ["amex","01-18","01-24","The American Express","La Quinta, CA",["PGA WEST · Pete Dye Stadium Course","PGA WEST · Nicklaus Tournament Course","La Quinta Country Club"],"Regular","01-21"],
  ["sentry","01-25","01-30","The Sentry","San Diego, CA",["Torrey Pines Golf Course · South","Torrey Pines Golf Course · North"],"Regular","01-27"],
  ["pebble","02-01","02-07","AT&T Pebble Beach Pro-Am","Pebble Beach, CA",["Pebble Beach Golf Links","Spyglass Hill Golf Course"],"Signature","02-04"],
  ["phoenix","02-08","02-14","WM Phoenix Open","Scottsdale, AZ",["TPC Scottsdale · Stadium Course"],"Regular","02-11"],
  ["genesis","02-15","02-21","The Genesis Invitational","Pacific Palisades, CA",["Riviera Country Club"],"Signature"],
  ["feb-tbd","02-15","02-21","Additional event · TBD","Location TBD",[],"Regular"],
  ["cognizant","02-22","02-28","Cognizant Classic in The Palm Beaches","Palm Beach Gardens, FL",["PGA National Resort · The Champion"],"Regular"],
  ["cadillac","03-01","03-07","Cadillac Championship","Miami, FL",["Trump National Doral · Blue Monster"],"Signature"],
  ["players","03-08","03-14","THE PLAYERS Championship","Ponte Vedra Beach, FL",["TPC Sawgrass · THE PLAYERS Stadium Course"],"Regular","03-11","https://www.pgatour.com/tournaments/2027/the-players-championship/R2027011/overview"],
  ["arnold","03-15","03-21","Arnold Palmer Invitational presented by Mastercard","Orlando, FL",["Arnold Palmer’s Bay Hill Club & Lodge"],"Signature"],
  ["houston","03-22","03-28","Texas Children’s Houston Open","Houston, TX",["Memorial Park Golf Course"],"Regular"],
  ["valero","03-29","04-04","Valero Texas Open","San Antonio, TX",["TPC San Antonio · Oaks Course"],"Regular"],
  ["masters","04-05","04-11","Masters Tournament","Augusta, GA",["Augusta National Golf Club"],"Major"],
  ["heritage","04-12","04-18","RBC Heritage","Hilton Head Island, SC",["Harbour Town Golf Links"],"Signature"],
  ["zurich","04-19","04-25","Zurich Classic of New Orleans","Avondale, LA",["TPC Louisiana"],"Regular"],
  ["byron","04-26","05-02","THE CJ CUP Byron Nelson","McKinney, TX",["TPC Craig Ranch"],"Regular"],
  ["valspar","05-03","05-09","Valspar Championship","Palm Harbor, FL",["Innisbrook Resort · Copperhead Course"],"Regular"],
  ["truist","05-10","05-16","Truist Championship","Charlotte, NC",["Quail Hollow Club"],"Signature"],
  ["myrtle","05-10","05-16","ONEflight Myrtle Beach Classic","Myrtle Beach, SC",["The Dunes Golf and Beach Club"],"Regular"],
  ["pga-championship","05-17","05-23","PGA Championship","Frisco, TX",["PGA Frisco"],"Major"],
  ["charles","05-24","05-30","Charles Schwab Challenge","Fort Worth, TX",["Colonial Country Club"],"Regular"],
  ["memorial","05-31","06-06","the Memorial Tournament presented by Workday","Dublin, OH",["Muirfield Village Golf Club"],"Signature"],
  ["canadian","06-07","06-13","RBC Canadian Open","Caledon, Ontario",["TPC Toronto at Osprey Valley · North Course"],"Regular"],
  ["us-open","06-14","06-20","U.S. Open","Pebble Beach, CA",["Pebble Beach Golf Links"],"Major"],
  ["travelers","06-21","06-27","Travelers Championship","Cromwell, CT",["TPC River Highlands"],"Signature"],
  ["deere","06-28","07-04","John Deere Classic","Silvis, IL",["TPC Deere Run"],"Regular"],
  ["scottish","07-05","07-11","Genesis Scottish Open","North Berwick, Scotland",["The Renaissance Club"],"Regular"],
  ["isco","07-05","07-11","ISCO Championship","Louisville, KY",["Hurstbourne Country Club"],"Regular"],
  ["open","07-12","07-18","The Open Championship","Fife, Scotland",["St Andrews Links · Old Course"],"Major"],
  ["corales","07-12","07-18","Corales Puntacana Championship","Punta Cana, Dominican Republic",["Puntacana Resort & Club · Corales Golf Course"],"Regular"],
  ["3m","07-19","07-25","3M Open","Blaine, MN",["TPC Twin Cities"],"Regular"],
  ["sompo","07-26","08-01","Sompo Championship","Napa, CA",["Silverado Resort · North Course"],"Regular"],
  ["go","08-02","08-08","GO by Raymond James","Greensboro, NC",["Sedgefield Country Club"],"Regular"],
  ["st-jude","08-09","08-15","FedEx St. Jude Championship","Memphis, TN",["TPC Southwind"],"Playoffs"],
  ["bmw","08-16","08-22","BMW Championship","Jersey City, NJ",["Liberty National Golf Club"],"Playoffs"],
  ["tour-championship","08-23","08-29","TOUR Championship","Atlanta, GA",["East Lake Golf Club"],"Playoffs"]
].map(([key,start,end,name,location,courses,category,playStart,website]) => ({
  key, start:"2027-"+start, end:"2027-"+end, name, location, courses, category,
  playStart:playStart ? "2027-"+playStart : "", website
}));
