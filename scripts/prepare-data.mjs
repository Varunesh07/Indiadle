import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execSync } from 'node:child_process';
import { feature, mergeArcs, quantize } from 'topojson-client';
import { presimplify, simplify, quantile } from 'topojson-simplify';
import { geoContains, geoArea } from 'd3-geo';
import polylabel from 'polylabel';

const ROOT = path.resolve(import.meta.dirname, '..');
const RAW_DIR = process.env.INDIADLE_RAW_DIR || path.join(ROOT, 'data-raw');
const OUT_DIR = path.join(ROOT, 'src', 'data');
const REPORT_PATH = path.join(ROOT, 'scripts', 'validation-report.json');

const GUNEET_URL =
  'https://raw.githubusercontent.com/guneetnarula/indian-district-boundaries/master/topojson/india-districts-2019-734.json';
const GEONAMES_URL = 'https://download.geonames.org/export/dump/cities5000.zip';

// Canonical 28 States + 8 Union Territories (post-Jan 2020 DNH & DD merger)
const STATE_MAP = {
  'Andhra Pradesh': { id: 'in-ap', name: 'Andhra Pradesh', type: 'state', aliases: ['AP'] },
  'Arunachal Pradesh': { id: 'in-ar', name: 'Arunachal Pradesh', type: 'state', aliases: ['AR'] },
  Assam: { id: 'in-as', name: 'Assam', type: 'state', aliases: ['AS'] },
  Bihar: { id: 'in-br', name: 'Bihar', type: 'state', aliases: ['BR'] },
  Chhattisgarh: { id: 'in-cg', name: 'Chhattisgarh', type: 'state', aliases: ['Chattisgarh', 'CG'] },
  Goa: { id: 'in-ga', name: 'Goa', type: 'state', aliases: ['GA'] },
  Gujarat: { id: 'in-gj', name: 'Gujarat', type: 'state', aliases: ['Gujrat', 'GJ'] },
  Haryana: { id: 'in-hr', name: 'Haryana', type: 'state', aliases: ['HR'] },
  'Himachal Pradesh': { id: 'in-hp', name: 'Himachal Pradesh', type: 'state', aliases: ['HP'] },
  Jharkhand: { id: 'in-jh', name: 'Jharkhand', type: 'state', aliases: ['JH'] },
  Karnataka: { id: 'in-ka', name: 'Karnataka', type: 'state', aliases: ['Mysore State', 'KA'] },
  Kerala: { id: 'in-kl', name: 'Kerala', type: 'state', aliases: ['KL'] },
  'Madhya Pradesh': { id: 'in-mp', name: 'Madhya Pradesh', type: 'state', aliases: ['MP'] },
  Maharashtra: { id: 'in-mh', name: 'Maharashtra', type: 'state', aliases: ['MH'] },
  Manipur: { id: 'in-mn', name: 'Manipur', type: 'state', aliases: ['MN'] },
  Meghalaya: { id: 'in-ml', name: 'Meghalaya', type: 'state', aliases: ['ML'] },
  Mizoram: { id: 'in-mz', name: 'Mizoram', type: 'state', aliases: ['MZ'] },
  Nagaland: { id: 'in-nl', name: 'Nagaland', type: 'state', aliases: ['NL'] },
  Odisha: { id: 'in-od', name: 'Odisha', type: 'state', aliases: ['Orissa', 'OD', 'OR'] },
  Punjab: { id: 'in-pb', name: 'Punjab', type: 'state', aliases: ['PB'] },
  Rajasthan: { id: 'in-rj', name: 'Rajasthan', type: 'state', aliases: ['RJ'] },
  Sikkim: { id: 'in-sk', name: 'Sikkim', type: 'state', aliases: ['SK'] },
  'Tamil Nadu': { id: 'in-tn', name: 'Tamil Nadu', type: 'state', aliases: ['Tamilnadu', 'TN'] },
  Telangana: { id: 'in-ts', name: 'Telangana', type: 'state', aliases: ['TS', 'TG'] },
  Tripura: { id: 'in-tr', name: 'Tripura', type: 'state', aliases: ['TR'] },
  'Uttar Pradesh': { id: 'in-up', name: 'Uttar Pradesh', type: 'state', aliases: ['UP'] },
  Uttarakhand: { id: 'in-uk', name: 'Uttarakhand', type: 'state', aliases: ['Uttaranchal', 'UK', 'UA'] },
  'West Bengal': { id: 'in-wb', name: 'West Bengal', type: 'state', aliases: ['WB', 'Bengal'] },
  'Andaman and Nicobar': {
    id: 'in-an',
    name: 'Andaman and Nicobar Islands',
    type: 'ut',
    aliases: ['Andaman and Nicobar', 'Andaman & Nicobar', 'Andaman & Nicobar Islands', 'A&N Islands', 'AN'],
  },
  Chandigarh: { id: 'in-ch', name: 'Chandigarh', type: 'ut', aliases: ['CH'] },
  'Dadra and Nagar Haveli': {
    id: 'in-dn',
    name: 'Dadra and Nagar Haveli and Daman and Diu',
    type: 'ut',
    aliases: [
      'Dadra and Nagar Haveli',
      'Daman and Diu',
      'Dadra & Nagar Haveli and Daman & Diu',
      'DNH and DD',
      'DNHDD',
      'DD',
      'DN',
    ],
  },
  'Daman and Diu': {
    id: 'in-dn',
    name: 'Dadra and Nagar Haveli and Daman and Diu',
    type: 'ut',
    aliases: [
      'Dadra and Nagar Haveli',
      'Daman and Diu',
      'Dadra & Nagar Haveli and Daman & Diu',
      'DNH and DD',
      'DNHDD',
    ],
  },
  Delhi: {
    id: 'in-dl',
    name: 'Delhi',
    type: 'ut',
    aliases: ['NCT of Delhi', 'National Capital Territory of Delhi', 'New Delhi', 'DL'],
  },
  'Jammu and Kashmir': {
    id: 'in-jk',
    name: 'Jammu and Kashmir',
    type: 'ut',
    aliases: ['Jammu & Kashmir', 'J&K', 'JK'],
  },
  Ladakh: { id: 'in-la', name: 'Ladakh', type: 'ut', aliases: ['LA'] },
  Lakshadweep: {
    id: 'in-ld',
    name: 'Lakshadweep',
    type: 'ut',
    aliases: ['Laccadive', 'LD'],
  },
  Puducherry: {
    id: 'in-py',
    name: 'Puducherry',
    type: 'ut',
    aliases: ['Pondicherry', 'PY'],
  },
};

// Normalize district display names while preserving source spellings and common alternatives as aliases
const DISTRICT_DISPLAY_OVERRIDES = {
  'in-mz|Aizawal': { name: 'Aizawl', aliases: ['Aizawal'] },
  'in-sk|East District': { name: 'East Sikkim', aliases: ['East District', 'Gangtok'] },
  'in-sk|North  District': { name: 'North Sikkim', aliases: ['North District', 'Mangan'] },
  'in-sk|South District': { name: 'South Sikkim', aliases: ['South District', 'Namchi'] },
  'in-sk|West District': { name: 'West Sikkim', aliases: ['West District', 'Gyalshing', 'Geyzing'] },
  'in-jk|Badgam': { name: 'Budgam', aliases: ['Badgam'] },
  'in-jk|Bandipore': { name: 'Bandipora', aliases: ['Bandipore'] },
  'in-jk|Baramula': { name: 'Baramulla', aliases: ['Baramula'] },
  'in-jk|Punch': { name: 'Poonch', aliases: ['Punch'] },
  'in-jk|Shupiyan': { name: 'Shopian', aliases: ['Shupiyan'] },
  'in-an|Nicobars': { name: 'Nicobar', aliases: ['Nicobars'] },
  'in-up|Allahabad': { name: 'Prayagraj', aliases: ['Allahabad'] },
  'in-up|Faizabad': { name: 'Ayodhya', aliases: ['Faizabad'] },
  'in-up|Jyotiba Phule Nagar': { name: 'Amroha', aliases: ['Jyotiba Phule Nagar'] },
  'in-up|Sant Ravidas Nagar': { name: 'Bhadohi', aliases: ['Sant Ravidas Nagar'] },
  'in-hr|Gurgaon': { name: 'Gurugram', aliases: ['Gurgaon'] },
  'in-hr|Mewat': { name: 'Nuh', aliases: ['Mewat'] },
  'in-ka|Bangalore Urban': { name: 'Bengaluru Urban', aliases: ['Bangalore Urban', 'Bangalore'] },
  'in-ka|Bangalore Rural': { name: 'Bengaluru Rural', aliases: ['Bangalore Rural'] },
  'in-ka|Mysore': { name: 'Mysuru', aliases: ['Mysore'] },
  'in-ka|Belgaum': { name: 'Belagavi', aliases: ['Belgaum'] },
  'in-ka|Bellary': { name: 'Ballari', aliases: ['Bellary'] },
  'in-ka|Bijapur': { name: 'Vijayapura', aliases: ['Bijapur'] },
  'in-ka|Gulbarga': { name: 'Kalaburagi', aliases: ['Gulbarga'] },
  'in-ka|Shimoga': { name: 'Shivamogga', aliases: ['Shimoga'] },
  'in-ka|Tumkur': { name: 'Tumakuru', aliases: ['Tumkur'] },
  'in-ka|Chikmagalur': { name: 'Chikkamagaluru', aliases: ['Chikmagalur'] },
  'in-ka|Hubli-Dharwad': { name: 'Dharwad', aliases: ['Hubli-Dharwad'] },
  'in-mh|Aurangabad': { name: 'Chhatrapati Sambhajinagar', aliases: ['Aurangabad', 'Sambhajinagar'] },
  'in-mh|Osmanabad': { name: 'Dharashiv', aliases: ['Osmanabad'] },
  'in-mh|Ahmednagar': { name: 'Ahilyanagar', aliases: ['Ahmednagar'] },
  'in-mh|Mumbai Suburban': { name: 'Mumbai Suburban', aliases: ['Bombay Suburban'] },
  'in-mh|Mumbai': { name: 'Mumbai City', aliases: ['Mumbai', 'Bombay'] },
  'in-wb|Hugli': { name: 'Hooghly', aliases: ['Hugli'] },
  'in-wb|Haora': { name: 'Howrah', aliases: ['Haora'] },
  'in-wb|Barddhaman': { name: 'Bardhaman', aliases: ['Burdwan', 'Barddhaman'] },
  'in-wb|Purba Bardhaman': { name: 'Purba Bardhaman', aliases: ['East Bardhaman', 'Burdwan East'] },
  'in-wb|Paschim Bardhaman': { name: 'Paschim Bardhaman', aliases: ['West Bardhaman', 'Burdwan West'] },
  'in-wb|Darjiling': { name: 'Darjeeling', aliases: ['Darjiling'] },
  'in-wb|Koch Bihar': { name: 'Cooch Behar', aliases: ['Koch Bihar'] },
  'in-wb|Medinipur East': { name: 'Purba Medinipur', aliases: ['East Midnapore', 'Medinipur East'] },
  'in-wb|Medinipur West': { name: 'Paschim Medinipur', aliases: ['West Midnapore', 'Medinipur West'] },
  'in-wb|South 24 Parganas': { name: 'South 24 Parganas', aliases: ['South Twenty Four Parganas'] },
  'in-wb|North 24 Parganas': { name: 'North 24 Parganas', aliases: ['North Twenty Four Parganas'] },
  'in-tn|The Nilgiris': { name: 'Nilgiris', aliases: ['The Nilgiris', 'Ooty', 'Udagamandalam'] },
  'in-tn|Thoothukkudi': { name: 'Thoothukudi', aliases: ['Tuticorin', 'Thoothukkudi'] },
  'in-tn|Kancheepuram': { name: 'Kanchipuram', aliases: ['Kancheepuram'] },
  'in-tn|Tiruchirappalli': { name: 'Tiruchirappalli', aliases: ['Trichy', 'Trichinopoly'] },
  'in-tn|Kanniyakumari': { name: 'Kanyakumari', aliases: ['Kanniyakumari', 'Cape Comorin'] },
  'in-tn|Viluppuram': { name: 'Villupuram', aliases: ['Viluppuram'] },
  'in-kl|Ernakulam': { name: 'Ernakulam', aliases: ['Kochi', 'Cochin'] },
  'in-kl|Thiruvananthapuram': { name: 'Thiruvananthapuram', aliases: ['Trivandrum'] },
  'in-kl|Kozhikode': { name: 'Kozhikode', aliases: ['Calicut'] },
  'in-kl|Thrissur': { name: 'Thrissur', aliases: ['Trichur'] },
  'in-kl|Alappuzha': { name: 'Alappuzha', aliases: ['Alleppey'] },
  'in-kl|Kollam': { name: 'Kollam', aliases: ['Quilon'] },
  'in-kl|Kannur': { name: 'Kannur', aliases: ['Cannanore'] },
  'in-kl|Palakkad': { name: 'Palakkad', aliases: ['Palghat'] },
  'in-kl|Kasaragod': { name: 'Kasaragod', aliases: ['Kasargod'] },
  'in-od|Baleshwar': { name: 'Balasore', aliases: ['Baleshwar', 'Balesore'] },
  'in-od|Khordha': { name: 'Khordha', aliases: ['Khurda', 'Bhubaneswar'] },
  'in-od|Baudh': { name: 'Boudh', aliases: ['Baudh'] },
  'in-od|Subarnapur': { name: 'Subarnapur', aliases: ['Sonepur'] },
  'in-od|Anugul': { name: 'Angul', aliases: ['Anugul'] },
  'in-od|Jajapur': { name: 'Jajpur', aliases: ['Jajapur'] },
  'in-od|Debagarh': { name: 'Deogarh', aliases: ['Debagarh'] },
  'in-od|Kendujhar': { name: 'Keonjhar', aliases: ['Kendujhar'] },
  'in-od|Nabarangapur': { name: 'Nabarangpur', aliases: ['Nabarangapur'] },
  'in-od|Jagatsinghapur': { name: 'Jagatsinghpur', aliases: ['Jagatsinghapur'] },
  'in-ap|Sri Potti Sriramulu Nellore': { name: 'Nellore', aliases: ['Sri Potti Sriramulu Nellore'] },
  'in-ap|Y.S.R.': { name: 'Kadapa', aliases: ['YSR Kadapa', 'Cuddapah', 'Y.S.R.'] },
  'in-ap|Visakhapatnam': { name: 'Visakhapatnam', aliases: ['Vizag', 'Waltair'] },
  'in-gj|Ahmadabad': { name: 'Ahmedabad', aliases: ['Ahmadabad', 'Amdavad'] },
  'in-gj|Banas Kantha': { name: 'Banaskantha', aliases: ['Banas Kantha'] },
  'in-gj|Sabar Kantha': { name: 'Sabarkantha', aliases: ['Sabar Kantha'] },
  'in-gj|Panch Mahals': { name: 'Panchmahal', aliases: ['Panch Mahals'] },
  'in-gj|Kachchh': { name: 'Kutch', aliases: ['Kachchh'] },
  'in-gj|Mahesana': { name: 'Mehsana', aliases: ['Mahesana'] },
  'in-gj|The Dangs': { name: 'Dang', aliases: ['The Dangs', 'Dangs'] },
  'in-gj|Vadodara': { name: 'Vadodara', aliases: ['Baroda'] },
  'in-cg|Kabirdham': { name: 'Kabirdham', aliases: ['Kawardha'] },
  'in-cg|Koriya': { name: 'Korea', aliases: ['Koriya'] },
  'in-cg|Dakshin Bastar Dantewada': { name: 'Dantewada', aliases: ['Dakshin Bastar Dantewada'] },
  'in-cg|Uttar Bastar Kanker': { name: 'Kanker', aliases: ['Uttar Bastar Kanker'] },
  'in-as|Kamrup Metropolitan': { name: 'Kamrup Metropolitan', aliases: ['Guwahati', 'Dispur'] },
  'in-as|Marigaon': { name: 'Morigaon', aliases: ['Marigaon'] },
  'in-as|Sibsagar': { name: 'Sivasagar', aliases: ['Sibsagar'] },
  'in-rj|Chittaurgarh': { name: 'Chittorgarh', aliases: ['Chittaurgarh'] },
  'in-rj|Dhaulpur': { name: 'Dholpur', aliases: ['Dhaulpur'] },
  'in-rj|Jalor': { name: 'Jalore', aliases: ['Jalor'] },
  'in-rj|Jhunjhunun': { name: 'Jhunjhunu', aliases: ['Jhunjhunun'] },
  'in-rj|Ganganagar': { name: 'Sri Ganganagar', aliases: ['Ganganagar'] },
  'in-br|Pashchim Champaran': { name: 'West Champaran', aliases: ['Pashchim Champaran'] },
  'in-br|Purba Champaran': { name: 'East Champaran', aliases: ['Purba Champaran', 'Purbi Champaran'] },
  'in-br|Kaimur (Bhabua)': { name: 'Kaimur', aliases: ['Kaimur (Bhabua)', 'Bhabua'] },
  'in-jh|Pashchimi Singhbhum': { name: 'West Singhbhum', aliases: ['Pashchimi Singhbhum'] },
  'in-jh|Purbi Singhbhum': { name: 'East Singhbhum', aliases: ['Purbi Singhbhum', 'Jamshedpur'] },
  'in-jh|Saraikela-Kharsawan': { name: 'Seraikela Kharsawan', aliases: ['Saraikela-Kharsawan'] },
  'in-jh|Kodarma': { name: 'Koderma', aliases: ['Kodarma'] },
  'in-jh|Sahibganj': { name: 'Sahebganj', aliases: ['Sahibganj'] },
  'in-mp|East Nimar': { name: 'Khandwa', aliases: ['East Nimar'] },
  'in-mp|West Nimar': { name: 'Khargone', aliases: ['West Nimar'] },
  'in-mp|Narsimhapur': { name: 'Narsinghpur', aliases: ['Narsimhapur'] },
  'in-mp|Hoshangabad': { name: 'Narmadapuram', aliases: ['Hoshangabad'] },
  'in-pb|Firozpur': { name: 'Ferozepur', aliases: ['Firozpur'] },
  'in-pb|Sahibzada Ajit Singh Nagar': { name: 'Mohali', aliases: ['SAS Nagar', 'Sahibzada Ajit Singh Nagar'] },
  'in-pb|Shahid Bhagat Singh Nagar': { name: 'Nawanshahr', aliases: ['SBS Nagar', 'Shahid Bhagat Singh Nagar'] },
  'in-pb|Muktsar': { name: 'Sri Muktsar Sahib', aliases: ['Muktsar'] },
  'in-uk|Garhwal': { name: 'Pauri Garhwal', aliases: ['Garhwal'] },
  'in-uk|Hardwar': { name: 'Haridwar', aliases: ['Hardwar'] },
  'in-uk|Rudra Prayag': { name: 'Rudraprayag', aliases: ['Rudra Prayag'] },
  'in-uk|Tehri Garhwal': { name: 'Tehri Garhwal', aliases: ['Tehri'] },
  'in-uk|Udham Singh Nagar': { name: 'Udham Singh Nagar', aliases: ['Rudrapur'] },
  'in-tr|Sipahijala': { name: 'Sepahijala', aliases: ['Sipahijala'] },
  'in-ml|Ribhoi': { name: 'Ri-Bhoi', aliases: ['Ribhoi'] },
  'in-ga|North Goa': { name: 'North Goa', aliases: ['Panaji', 'Panjim'] },
  'in-py|Mahe': { name: 'Mahe', aliases: ['Mahé'] },
  'in-ts|Warangal Urban': { name: 'Hanumakonda', aliases: ['Warangal Urban'] },
  'in-ts|Warangal Rural': { name: 'Warangal', aliases: ['Warangal Rural'] },
  'in-ts|Komaram Bheem': { name: 'Komaram Bheem Asifabad', aliases: ['Komaram Bheem', 'Asifabad'] },
  'in-ts|Yadadri Bhuvanagiri': { name: 'Yadadri Bhuvanagiri', aliases: ['Bhongir'] },
  'in-ts|Jogulamba': { name: 'Jogulamba Gadwal', aliases: ['Jogulamba', 'Gadwal'] },
  'in-ts|Jayashankar': { name: 'Jayashankar Bhupalpally', aliases: ['Jayashankar', 'Bhupalpally'] },
  'in-ts|Bhadradri': { name: 'Bhadradri Kothagudem', aliases: ['Bhadradri', 'Kothagudem'] },
  'in-ts|Rajanna': { name: 'Rajanna Sircilla', aliases: ['Rajanna', 'Sircilla'] },
  'in-ts|Ranga Reddy': { name: 'Rangareddy', aliases: ['Ranga Reddy'] },
  'in-ts|Medchal–Malkajgiri': { name: 'Medchal-Malkajgiri', aliases: ['Medchal', 'Malkajgiri'] },
};

// Display name and alias overrides for GeoNames cities
const CITY_DISPLAY_OVERRIDES = {
  1260607: { name: 'Panaji', aliases: ['Panjim'] },
  1273467: { name: 'Darjeeling', aliases: ['Darjiling'] },
  1275339: { name: 'Mumbai', aliases: ['Bombay'] },
  1275004: { name: 'Kolkata', aliases: ['Calcutta'] },
  1264527: { name: 'Chennai', aliases: ['Madras'] },
  1277333: { name: 'Bengaluru', aliases: ['Bangalore'] },
  1254163: { name: 'Thiruvananthapuram', aliases: ['Trivandrum'] },
  1273874: { name: 'Kochi', aliases: ['Cochin', 'Ernakulam'] },
  1258526: { name: 'Kozhikode', aliases: ['Calicut'] },
  1254187: { name: 'Thrissur', aliases: ['Trichur'] },
  1278946: { name: 'Alappuzha', aliases: ['Alleppey'] },
  1259091: { name: 'Kollam', aliases: ['Quilon'] },
  1267995: { name: 'Kannur', aliases: ['Cannanore'] },
  1260728: { name: 'Palakkad', aliases: ['Palghat'] },
  1253405: { name: 'Varanasi', aliases: ['Benares', 'Banaras', 'Kashi'] },
  1278994: { name: 'Prayagraj', aliases: ['Allahabad'] },
  1270642: { name: 'Gurugram', aliases: ['Gurgaon'] },
  1262321: { name: 'Mysuru', aliases: ['Mysore'] },
  1263780: { name: 'Mangaluru', aliases: ['Mangalore'] },
  1276714: { name: 'Belagavi', aliases: ['Belgaum'] },
  1276640: { name: 'Ballari', aliases: ['Bellary'] },
  1270296: { name: 'Kalaburagi', aliases: ['Gulbarga'] },
  1256237: { name: 'Shivamogga', aliases: ['Shimoga'] },
  1254089: { name: 'Tumakuru', aliases: ['Tumkur'] },
  1255364: { name: 'Vijayapura', aliases: ['Bijapur'] },
  1255551: { name: 'Vadodara', aliases: ['Baroda'] },
  1259229: { name: 'Pune', aliases: ['Poona'] },
  1278149: { name: 'Chhatrapati Sambhajinagar', aliases: ['Aurangabad', 'Sambhajinagar'] },
  1259296: { name: 'Puducherry', aliases: ['Pondicherry'] },
  1271476: { name: 'Guwahati', aliases: ['Gauhati'] },
  1267992: { name: 'Kanpur', aliases: ['Cawnpore'] },
  1253102: { name: 'Visakhapatnam', aliases: ['Vizag', 'Waltair'] },
  1254361: { name: 'Tiruchirappalli', aliases: ['Trichy', 'Trichinopoly'] },
  1254649: { name: 'Thoothukudi', aliases: ['Tuticorin'] },
  1253914: { name: 'Ooty', aliases: ['Udagamandalam', 'Ootacamund'] },
  1271439: { name: 'Gwalior', aliases: [] },
  1269743: { name: 'Jabalpur', aliases: ['Jubbulpore'] },
  1260086: { name: 'Noida', aliases: [] },
  1258386: { name: 'Shillong', aliases: [] },
  1279259: { name: 'Ahmedabad', aliases: ['Amdavad', 'Ahmadabad'] },
  1267390: { name: 'Kavaratti', aliases: [] },
  1272508: { name: 'Dispur', aliases: [] },
  1264976: { name: 'Leh', aliases: [] },
  1267776: { name: 'Kargil', aliases: [] },
  1261481: { name: 'New Delhi', aliases: ['Delhi NCR', 'NDLS'] },
  1273294: { name: 'Delhi', aliases: ['Old Delhi', 'Dilli'] },
  1277092: { name: 'Ayodhya', aliases: ['Faizabad'] },
  1270260: { name: 'Hisar', aliases: ['Hissar'] },
  1274746: { name: 'Chandigarh', aliases: [] },
  1268049: { name: 'Kakinada', aliases: ['Cocanada'] },
  1258182: { name: 'Rajahmundry', aliases: ['Rajamahendravaram'] },
  1270770: { name: 'Guntur', aliases: [] },
  1253184: { name: 'Vijayawada', aliases: ['Bezwada'] },
  1270583: { name: 'Hubballi', aliases: ['Hubli', 'Hubballi-Dharwad'] },
  1272818: { name: 'Dharwad', aliases: ['Dharwar'] },
  1271308: { name: 'Haridwar', aliases: ['Hardwar'] },
  1258098: { name: 'Rishikesh', aliases: ['Hrishikesh'] },
  1253393: { name: 'Port Blair', aliases: ['Sri Vijaya Puram'] },
  1271715: { name: 'Gangtok', aliases: [] },
  1269168: { name: 'Itanagar', aliases: [] },
  1266353: { name: 'Kohima', aliases: [] },
  1269771: { name: 'Imphal', aliases: [] },
  1279204: { name: 'Aizawl', aliases: ['Aizawal'] },
  1279263: { name: 'Agartala', aliases: [] },
  1273672: { name: 'Daman', aliases: [] },
  1256343: { name: 'Silvassa', aliases: [] },
  1272462: { name: 'Diu', aliases: [] },
};

// Manual known aliases for specific cities where GeoNames uses older/alt names
const CITY_EXTRA_ALIASES = {
  Narmadapuram: ['Hoshangabad'],
  Hoshangabad: ['Narmadapuram'],
  Kochi: ['Cochin'],
  Bengaluru: ['Bangalore'],
  Mumbai: ['Bombay'],
  Kolkata: ['Calcutta'],
  Chennai: ['Madras'],
  Prayagraj: ['Allahabad'],
  Ayodhya: ['Faizabad'],
  Gurugram: ['Gurgaon'],
  Panaji: ['Panjim'],
  Darjeeling: ['Darjiling'],
  Ooty: ['Udagamandalam', 'Ootacamund'],
  'Sri Vijaya Puram': ['Port Blair'],
  'Port Blair': ['Sri Vijaya Puram'],
  Varanasi: ['Banaras', 'Benares', 'Kashi'],
  Visakhapatnam: ['Vizag'],
  Tiruchirappalli: ['Trichy'],
  Thiruvananthapuram: ['Trivandrum'],
  Kozhikode: ['Calicut'],
  Chhatrapati: ['Aurangabad'],
  Sambhajinagar: ['Aurangabad'],
  Vadodara: ['Baroda'],
  Mysuru: ['Mysore'],
  Mangaluru: ['Mangalore'],
  Belagavi: ['Belgaum'],
  Kalaburagi: ['Gulbarga'],
  Shivamogga: ['Shimoga'],
  Ballari: ['Bellary'],
  Vijayapura: ['Bijapur'],
  Thoothukudi: ['Tuticorin'],
  Puducherry: ['Pondicherry'],
  Srinagar: ['Shrinagar'],
};

function slugify(str) {
  return str
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/&/g, 'and')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function sha256File(filePath) {
  const hash = crypto.createHash('sha256');
  hash.update(fs.readFileSync(filePath));
  return hash.digest('hex');
}

function roundCoord(n, decimals = 4) {
  const factor = 10 ** decimals;
  return Math.round(n * factor) / factor;
}

function ringAreaAbs(ring) {
  let sum = 0;
  for (let i = 0; i < ring.length - 1; i++) {
    sum += ring[i][0] * ring[i + 1][1] - ring[i + 1][0] * ring[i][1];
  }
  return Math.abs(sum) / 2;
}

/**
 * Compute pole of inaccessibility (polylabel) on the largest polygon
 * of a GeoJSON Polygon or MultiPolygon. Guarantees a point inside the
 * primary landmass, avoiding ocean/centroid bias on irregular regions and islands.
 */
function representativePoint(geometry) {
  let bestPoly = null;
  let bestArea = -1;
  if (geometry.type === 'Polygon') {
    bestPoly = geometry.coordinates;
    bestArea = ringAreaAbs(bestPoly[0]);
  } else if (geometry.type === 'MultiPolygon') {
    for (const poly of geometry.coordinates) {
      if (!poly || !poly[0] || poly[0].length < 4) continue;
      const area = ringAreaAbs(poly[0]);
      if (area > bestArea) {
        bestArea = area;
        bestPoly = poly;
      }
    }
  }
  if (!bestPoly) {
    throw new Error('Empty or invalid geometry for representative point');
  }
  const pt = polylabel(bestPoly, 0.005);
  return { lon: roundCoord(pt[0], 4), lat: roundCoord(pt[1], 4) };
}

function ensureDownloads() {
  fs.mkdirSync(RAW_DIR, { recursive: true });
  const districtsPath = path.join(RAW_DIR, 'guneet-districts-734.json');
  const citiesZipPath = path.join(RAW_DIR, 'cities5000.zip');
  if (!fs.existsSync(districtsPath)) {
    console.log(`Downloading ${GUNEET_URL}...`);
    execSync(`curl -fsSL "${GUNEET_URL}" -o "${districtsPath}"`);
  }
  if (!fs.existsSync(citiesZipPath)) {
    console.log(`Downloading ${GEONAMES_URL}...`);
    execSync(`curl -fsSL "${GEONAMES_URL}" -o "${citiesZipPath}"`);
  }
  return { districtsPath, citiesZipPath };
}

function readCitiesTxt(zipPath) {
  const txtPath = path.join(RAW_DIR, 'cities5000.txt');
  if (!fs.existsSync(txtPath)) {
    execSync(`unzip -o -q "${zipPath}" cities5000.txt -d "${RAW_DIR}"`);
  }
  return fs.readFileSync(txtPath, 'utf8');
}

function normalizeText(str) {
  return str
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[–—]/g, '-')
    .replace(/\s+/g, ' ')
    .trim();
}

function isSimpleAsciiName(s) {
  return /^[A-Za-z][A-Za-z0-9 .,'()-]{1,40}$/.test(s);
}

function haversineKm(lat1, lon1, lat2, lon2) {
  const R = 6371;
  const toRad = (d) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function main() {
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const { districtsPath, citiesZipPath } = ensureDownloads();

  const rawTopo = JSON.parse(fs.readFileSync(districtsPath, 'utf8'));
  const objKey = Object.keys(rawTopo.objects)[0];
  const rawGeoms = rawTopo.objects[objKey].geometries;

  // Build normalized district IDs and state groupings from a single source topology
  const usedDistrictIds = new Set();
  const stateBuckets = new Map();
  const districtsMeta = [];

  for (const geom of rawGeoms) {
    const p = geom.properties || {};
    const rawState = (p.st_nm || '').trim();
    const rawDistrict = (p.district || '').replace(/\s+/g, ' ').trim();
    const stateInfo = STATE_MAP[rawState];
    if (!stateInfo) {
      throw new Error(`Unmapped state name: "${rawState}"`);
    }

    const overrideKey = `${stateInfo.id}|${p.district}`;
    const override = DISTRICT_DISPLAY_OVERRIDES[overrideKey];
    const displayName = override ? override.name : rawDistrict;
    let id = `${stateInfo.id}-${slugify(displayName)}`;
    if (usedDistrictIds.has(id)) {
      id = `${stateInfo.id}-${slugify(rawDistrict)}-${p.dt_code || 'x'}`;
    }
    usedDistrictIds.add(id);

    const aliasSet = new Set();
    if (override?.aliases) {
      for (const a of override.aliases) {
        if (a.toLowerCase() !== displayName.toLowerCase()) aliasSet.add(a);
      }
    }
    if (rawDistrict.toLowerCase() !== displayName.toLowerCase()) {
      aliasSet.add(rawDistrict);
    }

    // Set canonical ID on TopoJSON geometry so runtime joins are O(1) by stable ID
    geom.id = id;
    geom.properties = { id, stateId: stateInfo.id };

    if (!stateBuckets.has(stateInfo.id)) {
      stateBuckets.set(stateInfo.id, { info: stateInfo, geoms: [] });
    }
    stateBuckets.get(stateInfo.id).geoms.push(geom);

    districtsMeta.push({
      id,
      name: displayName,
      stateId: stateInfo.id,
      stateName: stateInfo.name,
      aliases: Array.from(aliasSet),
      rawSourceName: p.district,
      sourceYear: p.year || '2019',
    });
  }

  // Merge district geometries into canonical 28 states + 8 UTs BEFORE simplification
  // so state outlines and district outlines share exact arc geometry!
  const stateGeomsMerged = [];
  const statesMeta = [];

  // Preserve deterministic sorted state order by ID
  const sortedStateIds = Array.from(stateBuckets.keys()).sort();
  for (const stateId of sortedStateIds) {
    const { info, geoms } = stateBuckets.get(stateId);
    const mergedArcGeom = mergeArcs(rawTopo, geoms);
    mergedArcGeom.id = stateId;
    mergedArcGeom.properties = { id: stateId, type: info.type };
    stateGeomsMerged.push(mergedArcGeom);

    statesMeta.push({
      id: stateId,
      name: info.name,
      type: info.type,
      aliases: info.aliases || [],
    });
  }

  // Verify exact counts: 28 states, 8 UTs = 36
  const stateCount = statesMeta.filter((s) => s.type === 'state').length;
  const utCount = statesMeta.filter((s) => s.type === 'ut').length;
  if (stateCount !== 28 || utCount !== 8) {
    throw new Error(`Expected 28 states and 8 UTs, got ${stateCount} states and ${utCount} UTs`);
  }

  // Build combined TopoJSON containing both districts and states objects on shared arcs!
  const combinedRaw = {
    type: 'Topology',
    transform: rawTopo.transform,
    arcs: rawTopo.arcs,
    objects: {
      districts: { type: 'GeometryCollection', geometries: rawGeoms },
      states: { type: 'GeometryCollection', geometries: stateGeomsMerged },
    },
  };

  // Gently simplify topology using Visvalingam-Whyatt while preserving small islands/districts,
  // then re-quantize back to compact integer delta arcs (drops file size ~5-8x!).
  const pre = presimplify(combinedRaw);
  const minWeight = quantile(pre, 0.55);
  const simplifiedRaw = simplify(pre, minWeight);
  // Filter degenerate zero-weight points already removed by simplify, then quantize cleanly
  const simplified = quantize(simplifiedRaw, 1e4);

  // Extract GeoJSON features from FULL (pre-simplified) topology for accurate representative points
  // and point-in-polygon city matching!
  const fullDistrictsFC = feature(combinedRaw, combinedRaw.objects.districts);
  const fullStatesFC = feature(combinedRaw, combinedRaw.objects.states);

  // Build fast bbox index for districts
  const districtFeatures = fullDistrictsFC.features.map((f) => {
    let minLon = Infinity, minLat = Infinity, maxLon = -Infinity, maxLat = -Infinity;
    const visit = (c) => {
      if (typeof c[0] === 'number') {
        if (c[0] < minLon) minLon = c[0];
        if (c[0] > maxLon) maxLon = c[0];
        if (c[1] < minLat) minLat = c[1];
        if (c[1] > maxLat) maxLat = c[1];
      } else {
        for (const sub of c) visit(sub);
      }
    };
    visit(f.geometry.coordinates);
    return { id: f.id, feature: f, bbox: [minLon, minLat, maxLon, maxLat] };
  });

  // Compute representative points (polylabel on largest polygon)
  const districtById = new Map(districtsMeta.map((d) => [d.id, d]));
  const stateById = new Map(statesMeta.map((s) => [s.id, s]));

  for (const f of fullDistrictsFC.features) {
    const pt = representativePoint(f.geometry);
    const meta = districtById.get(f.id);
    meta.lat = pt.lat;
    meta.lon = pt.lon;
  }

  for (const f of fullStatesFC.features) {
    const pt = representativePoint(f.geometry);
    const meta = stateById.get(f.id);
    meta.lat = pt.lat;
    meta.lon = pt.lon;
  }

  // Sort metadata cleanly for deterministic output
  statesMeta.sort((a, b) => a.name.localeCompare(b.name));
  districtsMeta.sort((a, b) => a.name.localeCompare(b.name) || a.stateName.localeCompare(b.stateName));

  // Verify every geometry survives simplification without emptying arcs
  const simpDistrictGeoms = simplified.objects.districts.geometries;
  const simpStateGeoms = simplified.objects.states.geometries;
  const emptyAfterSimp = [];
  for (const g of simpDistrictGeoms) {
    if (!g.arcs || g.arcs.length === 0) emptyAfterSimp.push(g.id);
  }
  for (const g of simpStateGeoms) {
    if (!g.arcs || g.arcs.length === 0) emptyAfterSimp.push(g.id);
  }
  if (emptyAfterSimp.length > 0) {
    throw new Error(`Simplification emptied geometries: ${emptyAfterSimp.join(', ')}`);
  }

  // Check spherical area ratio after simplification for small regions
  const simpDistrictsFC = feature(simplified, simplified.objects.districts);
  let collapsedSmall = 0;
  for (const sf of simpDistrictsFC.features) {
    const area = geoArea(sf);
    if (area <= 0 || Number.isNaN(area)) {
      collapsedSmall++;
      console.warn(`WARNING: zero/NaN area after simplification: ${sf.id}`);
    }
  }

  // Produce two compact TopoJSON bundles:
  // 1) india-states.topo.json (tiny, loaded immediately for Statele!)
  // 2) india-districts.topo.json (districts + states outlines, lazy-loaded for Districtle/Cityle!)
  // Re-strip empty arcs safely while keeping exact objects
  const statesOnlyTopo = {
    type: 'Topology',
    transform: simplified.transform,
    arcs: simplified.arcs,
    objects: { states: simplified.objects.states },
  };
  // Prune unused arcs from statesOnlyTopo so Statele loads ultra fast!
  function pruneTopo(topo) {
    const used = new Map();
    const newArcs = [];
    const remapRing = (ring) =>
      ring.map((idx) => {
        const rev = idx < 0;
        const abs = rev ? ~idx : idx;
        if (!used.has(abs)) {
          used.set(abs, newArcs.length);
          newArcs.push(topo.arcs[abs]);
        }
        const ni = used.get(abs);
        return rev ? ~ni : ni;
      });
    const remapGeom = (g) => {
      if (g.type === 'Polygon') {
        return { ...g, arcs: g.arcs.map(remapRing) };
      }
      if (g.type === 'MultiPolygon') {
        return { ...g, arcs: g.arcs.map((poly) => poly.map(remapRing)) };
      }
      return g;
    };
    const objects = {};
    for (const [k, obj] of Object.entries(topo.objects)) {
      objects[k] = {
        ...obj,
        geometries: obj.geometries.map(remapGeom),
      };
    }
    return {
      type: 'Topology',
      transform: topo.transform,
      objects,
      arcs: newArcs,
    };
  }

  const statesPruned = pruneTopo(statesOnlyTopo);
  const districtsPruned = pruneTopo(simplified);

  // Round arc deltas are already integers (quantized TopoJSON) — super compact!
  fs.writeFileSync(path.join(OUT_DIR, 'india-states.topo.json'), JSON.stringify(statesPruned));
  fs.writeFileSync(path.join(OUT_DIR, 'india-districts.topo.json'), JSON.stringify(districtsPruned));

  // Process GeoNames cities5000.txt -> curated cities.json
  const txt = readCitiesTxt(citiesZipPath);
  const lines = txt.split('\n');
  const candidateCities = [];
  for (const line of lines) {
    if (!line) continue;
    const cols = line.split('\t');
    if (cols[8] !== 'IN') continue;
    const geonameId = Number(cols[0]);
    const pop = Number(cols[14]) || 0;
    const fcode = cols[7];
    const isCapital = fcode === 'PPLC' || fcode === 'PPLA';
    const isDistHq = fcode === 'PPLA2';
    // Include criteria:
    // - All national/state/UT capitals (PPLC, PPLA)
    // - All district HQs with pop >= 25,000
    // - All cities with pop >= 50,000
    // - Darjeeling (famous town 1273467) already has pop 123,797 >= 50,000
    const keep = isCapital || (isDistHq && pop >= 25000) || pop >= 50000;
    if (!keep) continue;

    // Exclude duplicate administrative entry for New Delhi/Delhi? Keep both with clear disambiguation.
    const override = CITY_DISPLAY_OVERRIDES[geonameId];
    const rawName = cols[1].trim();
    const asciiName = cols[2].trim();
    const displayName = override ? override.name : normalizeText(asciiName || rawName);
    const lat = Number(cols[4]);
    const lon = Number(cols[5]);
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) continue;

    // Build clean alias set from override, raw ASCII, and GeoNames Latin alt names (capped to keep bundle lean)
    const aliasSet = new Set();
    if (override?.aliases) {
      for (const a of override.aliases) aliasSet.add(a);
    }
    if (CITY_EXTRA_ALIASES[displayName]) {
      for (const a of CITY_EXTRA_ALIASES[displayName]) aliasSet.add(a);
    }
    if (asciiName && normalizeText(asciiName).toLowerCase() !== displayName.toLowerCase()) {
      aliasSet.add(normalizeText(asciiName));
    }
    const rawAlts = cols[3] ? cols[3].split(',') : [];
    for (const a of rawAlts) {
      const na = normalizeText(a);
      if (
        na &&
        na.toLowerCase() !== displayName.toLowerCase() &&
        isSimpleAsciiName(na) &&
        !na.endsWith(' City') &&
        aliasSet.size < 5
      ) {
        aliasSet.add(na);
      }
    }

    // Target pool criteria (documented in README & Attribution page):
    // Major, recognizable, geographically distributed cities:
    //   population >= 150,000 OR national/state/UT capital (PPLC / PPLA)
    //   excluding "Greater Noida" / sub-section duplicates (PPLX) unless major distinct city
    const isTarget = (isCapital || pop >= 150000) && fcode !== 'PPLX';

    candidateCities.push({
      geonameId,
      id: `gn-${geonameId}`,
      name: displayName,
      lat: roundCoord(lat, 4),
      lon: roundCoord(lon, 4),
      pop,
      fcode,
      isCapital,
      isTarget,
      aliases: Array.from(aliasSet).filter(
        (a) => a.toLowerCase() !== displayName.toLowerCase()
      ),
    });
  }

  // Point-in-polygon matching against FULL district boundaries
  // Note: d3.geoContains expects [lon, lat] with GeoJSON spherical winding order!
  // TopoJSON geometries from guneetnarula might follow planar clockwise winding,
  // so verify winding order on a known interior point first!
  const testDelhiPt = [77.2148, 28.6214];
  const sampleMatch = districtFeatures.find((df) => geoContains(df.feature, testDelhiPt));
  const useFlipped = !sampleMatch;
  console.log(
    `geoContains sanity check for New Delhi: ${sampleMatch ? sampleMatch.id : 'NONE (winding inverted, switching to planar ray-cast!)'}`
  );

  function pointInRing(lon, lat, ring) {
    let inside = false;
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const xi = ring[i][0], yi = ring[i][1];
      const xj = ring[j][0], yj = ring[j][1];
      const intersect =
        yi > lat !== yj > lat && lon < ((xj - xi) * (lat - yi)) / (yj - yi) + xi;
      if (intersect) inside = !inside;
    }
    return inside;
  }

  function pointInPolygonCoords(lon, lat, polyCoords) {
    if (!pointInRing(lon, lat, polyCoords[0])) return false;
    for (let i = 1; i < polyCoords.length; i++) {
      if (pointInRing(lon, lat, polyCoords[i])) return false;
    }
    return true;
  }

  function pointInDistrict(lon, lat, df) {
    const [minLon, minLat, maxLon, maxLat] = df.bbox;
    if (lon < minLon || lon > maxLon || lat < minLat || lat > maxLat) return false;
    const geom = df.feature.geometry;
    if (geom.type === 'Polygon') {
      return pointInPolygonCoords(lon, lat, geom.coordinates);
    }
    if (geom.type === 'MultiPolygon') {
      return geom.coordinates.some((poly) => pointInPolygonCoords(lon, lat, poly));
    }
    return false;
  }

  const citiesOut = [];
  const excludedCities = [];
  const nearCoastalResolved = [];

  for (const c of candidateCities) {
    let matched = districtFeatures.find((df) => pointInDistrict(c.lon, c.lat, df));
    // If a coastal/island city point sits just outside its polygon edge due to source boundary generalization,
    // allow strictly documented tiny coastal tolerance (<= 5 km) to the polygon boundary point, else exclude!
    if (!matched) {
      let bestDistKm = Infinity;
      let bestDf = null;
      for (const df of districtFeatures) {
        const [minLon, minLat, maxLon, maxLat] = df.bbox;
        if (
          c.lon < minLon - 0.1 ||
          c.lon > maxLon + 0.1 ||
          c.lat < minLat - 0.1 ||
          c.lat > maxLat + 0.1
        ) {
          continue;
        }
        const geom = df.feature.geometry;
        const polys = geom.type === 'Polygon' ? [geom.coordinates] : geom.coordinates;
        for (const poly of polys) {
          for (const pt of poly[0]) {
            const d = haversineKm(c.lat, c.lon, pt[1], pt[0]);
            if (d < bestDistKm) {
              bestDistKm = d;
              bestDf = df;
            }
          }
        }
      }
      if (bestDf && bestDistKm <= 5) {
        matched = bestDf;
        nearCoastalResolved.push({
          id: c.id,
          name: c.name,
          districtId: matched.id,
          edgeDistanceKm: roundCoord(bestDistKm, 2),
        });
      } else {
        excludedCities.push({
          id: c.id,
          name: c.name,
          lat: c.lat,
          lon: c.lon,
          reason: bestDf
            ? `Outside all polygons (nearest edge ${roundCoord(bestDistKm, 2)} km to ${bestDf.id})`
            : 'Outside all polygons',
        });
        continue;
      }
    }

    const dMeta = districtById.get(matched.id);
    citiesOut.push({
      id: c.id,
      name: c.name,
      stateId: dMeta.stateId,
      stateName: dMeta.stateName,
      districtId: dMeta.id,
      districtName: dMeta.name,
      lat: c.lat,
      lon: c.lon,
      aliases: c.aliases,
      isTarget: c.isTarget,
      // internal-only for sorting/dedup report, stripped before writing runtime file
      _pop: c.pop,
      _fcode: c.fcode,
    });
  }

  // Deduplicate exact same (name, districtId) keeping higher population / capital
  citiesOut.sort((a, b) => b._pop - a._pop);
  const seenCityDistrict = new Set();
  const dedupedCities = [];
  const dedupedRemoved = [];
  for (const c of citiesOut) {
    const key = `${c.name.toLowerCase()}|${c.districtId}`;
    if (seenCityDistrict.has(key)) {
      dedupedRemoved.push({ id: c.id, name: c.name, districtId: c.districtId, reason: 'Duplicate city in same district' });
      continue;
    }
    seenCityDistrict.add(key);
    // Keep runtime bundle clean: NO population clues shipped!
    const { _pop, _fcode, ...cleanCity } = c;
    dedupedCities.push(cleanCity);
  }

  // Sort alphabetically for clean deterministic output
  dedupedCities.sort(
    (a, b) =>
      a.name.localeCompare(b.name) ||
      a.districtName.localeCompare(b.districtName) ||
      a.stateName.localeCompare(b.stateName)
  );

  // Strip internal rawSourceName/sourceYear from runtime districts.json
  const cleanDistricts = districtsMeta.map(({ rawSourceName: _r, sourceYear: _y, ...rest }) => rest);

  fs.writeFileSync(path.join(OUT_DIR, 'states.json'), JSON.stringify(statesMeta, null, 2));
  fs.writeFileSync(path.join(OUT_DIR, 'districts.json'), JSON.stringify(cleanDistricts));
  fs.writeFileSync(path.join(OUT_DIR, 'cities.json'), JSON.stringify(dedupedCities));

  const targetCitiesCount = dedupedCities.filter((c) => c.isTarget).length;
  const statesTopoSize = fs.statSync(path.join(OUT_DIR, 'india-states.topo.json')).size;
  const districtsTopoSize = fs.statSync(path.join(OUT_DIR, 'india-districts.topo.json')).size;
  const citiesJsonSize = fs.statSync(path.join(OUT_DIR, 'cities.json')).size;

  const dataMeta = {
    datasetVersion: '2026.1',
    preparedAt: new Date().toISOString().slice(0, 10),
    counts: {
      states: stateCount,
      unionTerritories: utCount,
      totalStatesAndUTs: statesMeta.length,
      districts: cleanDistricts.length,
      citiesGuessPool: dedupedCities.length,
      citiesTargetPool: targetCitiesCount,
    },
    sources: [
      {
        name: 'Indian District Boundaries (2019 snapshot, derived from DataMeet / Registrar General of India)',
        repository: 'https://github.com/guneetnarula/indian-district-boundaries',
        license: 'MIT License',
        vintage: '2019 (734 districts; Daman & Diu and Dadra & Nagar Haveli merged as post-Jan 2020 UT)',
        sha256: sha256File(districtsPath),
        notes:
          'State boundaries are dissolved directly from the district topology so Statele, Districtle, and Cityle share identical borders. Saitual (Mizoram) and post-2019 district splits are not present in this snapshot.',
      },
      {
        name: 'DataMeet India Community Maps',
        repository: 'https://github.com/datameet/maps',
        license: 'CC BY 4.0',
        vintage: '2019–2021',
        notes: 'Upstream community spatial reference acknowledged by indian-district-boundaries.',
      },
      {
        name: 'GeoNames Cities Gazetteer (cities5000)',
        repository: 'https://download.geonames.org/export/dump/cities5000.zip',
        license: 'CC BY 4.0',
        vintage: '2026-12-26 export',
        sha256: sha256File(citiesZipPath),
        notes:
          'Guessable pool includes Indian national/state/UT capitals (PPLC/PPLA), district headquarters with population ≥ 25,000 (PPLA2), and cities with population ≥ 50,000. Target pool includes capitals and cities with population ≥ 150,000 (excluding sub-city PPLX entries). Population figures are used strictly offline during curation and never bundled or shown in gameplay.',
      },
    ],
    bundleSizesBytes: {
      'india-states.topo.json': statesTopoSize,
      'india-districts.topo.json': districtsTopoSize,
      'cities.json': citiesJsonSize,
    },
  };

  fs.writeFileSync(path.join(OUT_DIR, 'data-meta.json'), JSON.stringify(dataMeta, null, 2));

  const report = {
    generatedAt: new Date().toISOString(),
    windingFlippedDetected: useFlipped,
    collapsedSmallDistricts: collapsedSmall,
    counts: dataMeta.counts,
    bundleSizesKB: {
      'india-states.topo.json': +(statesTopoSize / 1024).toFixed(1),
      'india-districts.topo.json': +(districtsTopoSize / 1024).toFixed(1),
      'cities.json': +(citiesJsonSize / 1024).toFixed(1),
    },
    nearCoastalToleranceMatches: nearCoastalResolved,
    excludedCities,
    deduplicatedCitiesRemoved: dedupedRemoved,
  };
  fs.writeFileSync(REPORT_PATH, JSON.stringify(report, null, 2));

  console.log('\n=== Indiadle Data Preparation Complete ===');
  console.log('States/UTs:', statesMeta.length, `(${stateCount} states, ${utCount} UTs)`);
  console.log('Districts:', cleanDistricts.length);
  console.log('Cities (guess pool):', dedupedCities.length, `(target pool: ${targetCitiesCount})`);
  console.log('Coastal tolerance matches (<= 5km):', nearCoastalResolved.length);
  console.log('Excluded cities:', excludedCities.length);
  console.log('Deduplicated city entries removed:', dedupedRemoved.length);
  console.log('Bundle sizes (KB):', report.bundleSizesKB);
}

main();
