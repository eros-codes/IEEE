/**
 * The English side of everything content.ts and content-courses.ts load, for the fields those files have no English
 * for: post bodies, course texts and syllabi, event sessions, photo captions, speakers and tags. content.ts applies it
 * at the end of every run and fills only fields that are still empty, so text typed in the panel is never overwritten.
 *
 * Links inside English bodies point to the English pages where they exist (/en/news, /en/events, /en/gallery);
 * courses have no English pages, so course links stay Persian. Names of people and companies are romanised here:
 * each person should confirm the spelling of their own name.
 */

/** English body of each post, by slug */
export const POST_BODY_EN: Record<string, string> = {
  'ieee-day-2025-tabriz-sahand': `
<p>IEEE Day was celebrated on Thursday 9 October 2025 in Khodapanah Hall at the Faculty of Electrical and Computer Engineering, University of Tabriz. The IEEE Student Branch at the University of Tabriz organised it together with the IEEE Student Branch at Sahand University of Technology, and students of both universities came along.</p>
<p>IEEE Day is celebrated around the world every year on the first Tuesday of October, in memory of the first gathering of IEEE members to share technical ideas in 1884, and IEEE branches and sections in many countries hold their own programmes on the days around it. The day’s global theme was “Leveraging Technology for a Better Tomorrow”.</p>
<h2>The programme</h2>
<ul>
<li><strong>Introducing IEEE:</strong> the programme opened with a talk about IEEE and what it does.</li>
<li><strong>A cake for the 141st anniversary:</strong> to mark 141 years since the first gathering of IEEE members, the celebration cake was cut together.</li>
<li><strong>Refreshments and conversation:</strong> students and members of the two branches had time to meet and talk.</li>
<li><strong>A group photo:</strong> the group photo with the “HAPPY IEEE DAY 2025” sign was one of the moments to remember.</li>
</ul>
<p>See the photos in the <a href="/en/gallery/ieee-day-2025">IEEE Day 2025 album</a>.</p>`,

  'yol-episode-1-1405': `
<p>The first talk of the series “YOL | A Road to the Future” was held on Saturday 5 December 2026 in Khodapanah Hall at the Faculty of Electrical and Computer Engineering, University of Tabriz, with Mr. Pouramiri, CEO of Ima Industrial Company, as the guest. The IEEE Student Branch at the University of Tabriz organised it with the Computer Engineering Scientific Association, and more than 60 students attended.</p>
<p>“Yol” means “road” in Turkish. The series has five parts; in each, a successful figure from industry and entrepreneurship talks about the professional road after university, from working in industry to filing patents, investment and entering the job market.</p>
<h2>What the talk covered</h2>
<p>Mr. Pouramiri talked about the role of electrical engineers in industrial projects and factories, covering:</p>
<ul>
<li><strong>Engineers’ work in a factory:</strong> from the power engineer’s calculation of the loads of the production line, lighting and utilities and the sizing of the generator, to the control engineer’s preparation of process documents and working out the control loops and sequences.</li>
<li><strong>Industrial control equipment and systems:</strong> an introduction to instrumentation, programmable logic controllers (PLCs) and the process control and monitoring systems used in industrial projects.</li>
<li><strong>Redundancy in industrial systems:</strong> planning backup computers and systems that take over at once, with no interruption, if the main system fails.</li>
<li><strong>Being ready before a project starts:</strong> why all equipment must be in place and tested before work begins. Drawing on one of his own projects near Kermanshah, he explained how a lack of preparation and untested equipment can stretch a two-day job to two or three weeks.</li>
</ul>
<p>As university classes have moved online, the dates of the next YOL talks will be announced on the <a href="/en/events/yol">YOL event page</a> and on the branch’s channels.</p>
<p>See the photos in the <a href="/en/gallery/yol-episode-1">album of the first YOL talk</a>.</p>`,

  'harekat-19-tabriz-1405': `
<p>The university round of the 19th Harekat Festival, the festival of the achievements of student scientific associations, was held from 6 to 10 December 2026 in the Student Affairs building of the University of Tabriz. This year the booths were organised by faculty, and the IEEE Student Branch at the University of Tabriz shared the booth of the Faculty of Electrical and Computer Engineering with the Computer Engineering Scientific Association (CEA).</p>
<p>The Governor of East Azerbaijan also visited the booths of the scientific associations on Tuesday 8 December during his visit to the festival, and talked with the students about their projects and achievements.</p>
<h2>Projects of the IEEE Student Branch</h2>
<p><strong>Ivy, the interactive robot:</strong> an emotional desk robot that interacts with people through touch sensors, a gyroscope, a light sensor, a camera and a digital microphone. Ivy was by far the most visited project of the booth.</p>
<p><strong>Two registered inventions:</strong></p>
<ul>
<li>A sensor that cuts the current in less than a microsecond when it touches a conductive object, whether metal or even a finger.</li>
<li>A “deep-learning-based analyser of frequency and of vibration and acoustic signals”: a sensor that constantly monitors the vibrations and sounds carried along cables to detect theft, sabotage and partial discharge on power towers, and sends alerts in real time.</li>
</ul>
<p><strong>The FOVA system:</strong> the central system that receives and monitors the data of these sensors, shows their status to users and raises an alert when something is wrong. After Ivy, FOVA drew the most interest from visitors.</p>
<p><strong>Soccer robots:</strong> a team of soccer robots with 16 infrared sensors and a multi-wheel drive, six of which play against each other on the field.</p>
<p><strong>A communication antenna:</strong> an antenna for stable data links up to 400 kilometres.</p>
<p><strong>The Avel website:</strong> a café and restaurant management system with a menu, table booking, reviews, games and an order-suggestion algorithm that gave correct suggestions in 98 percent of 400 different test scenarios.</p>
<h2>Projects of the Computer Engineering Scientific Association</h2>
<p>In the same booth, the Computer Engineering Scientific Association showed two interactive webcam games: a throwing game controlled by moving your hand in front of the camera, and a fruit-slicing game played by swinging a physical sword in front of the camera. Visitors enjoyed both. The association also showed software that estimates the cost of constructing a building from its plans and specifications.</p>
<p>Alongside the projects, visitors were also introduced to “Tech Pulse”, the IEEE Student Branch’s scientific magazine.</p>
<p>The results of the university round will be announced once judging is complete. The IEEE Student Branch at the University of Tabriz thanks every member who helped prepare and run the booth.</p>
<p>See more photos in the <a href="/en/gallery/harekat-19-tabriz-1405">Harekat Festival album</a>.</p>`,

  'shab-elm-tabriz-1405-best-booth': `
<p>“Science Night” was held at the University of Tabriz on Thursday 10 December 2026, with the support of the Iran National Science Foundation. The first Science Night in north-west Iran, its motto was “8 centuries of leading in science, one night together”, and its aim was to bring science to the public and show the university’s research to the people of the city, especially children and teenagers. The exhibition of booths from faculties, scientific associations and companies was open from 4 to 8 pm, followed by the closing ceremony in the university’s Vahdat Hall.</p>
<p>The IEEE Student Branch at the University of Tabriz showed a set of its members’ projects in robotics, smart health, industrial monitoring and software.</p>
<h2>The projects</h2>
<p><strong>Ivy, the interactive robot:</strong> an interactive desk robot that undergraduate computer engineering students designed and built to entertain children. Using touch sensors, a gyroscope, a light sensor, a camera and a digital microphone, Ivy senses what happens around it and responds with emotional behaviours such as reacting to being stroked and tickled, falling asleep, getting angry, talking and drawing. Children and families loved it.</p>
<p><strong>The MediBand system:</strong> a bilingual web system for monitoring patients remotely. Its smart wristband measures vital signs, including heart rate, blood pressure, blood oxygen and body temperature, and sends them to the doctor in real time.</p>
<p><strong>The FOVA system:</strong> a central system for monitoring power cables that receives, analyses and displays the data of sensors in the field and raises an alert when something is wrong. It builds on inventions registered by branch members for protecting power-grid equipment.</p>
<p><strong>The Avel website:</strong> a café and restaurant management system with a menu, table booking, reviews and games, and an order-suggestion algorithm that asks three to five questions about the customer’s mood and taste and makes three suggestions to match. In a test of 400 different scenarios, 98 percent of its suggestions were correct.</p>
<p><strong>A redesign of the Kimia Payesh website:</strong> a new user interface and structure for the company’s website.</p>
<h2>Named best booth</h2>
<p>At the end of the event, the booth of the Faculty of Electrical and Computer Engineering (the Computer Engineering Scientific Association and the IEEE Student Branch) was named the best booth of the University of Tabriz Science Night. The title belongs to a group of the faculty’s students who, despite little time and practical hurdles, shared their work with the public in simple, tangible terms.</p>
<p>The IEEE Student Branch at the University of Tabriz warmly thanks every member and friend who helped prepare and run the booth, and the Science Night secretariat of the University of Tabriz.</p>
<p>See more photos in the <a href="/en/gallery/shab-elm-tabriz-1405">Science Night album</a>.</p>`,

  'jabehdar-maralani-tribute-1405': `
<p>A ceremony honouring the scholarly and moral standing of Professor Parviz Jabehdar Maralani, a distinguished pioneer of electrical engineering in Iran, was held on Wednesday 16 December 2026. The Faculty of Electrical and Computer Engineering at the University of Tabriz organised it with student scientific associations, including IEEE University of Tabriz and the Biomedical Engineering Scientific Association, in recognition of more than half a century of the professor’s work in science, teaching, research and training generations of Iranian engineers.</p>
<p>Professor Jabehdar, a full professor at the School of Electrical and Computer Engineering of the University of Tehran and a former member of technical staff at Bell Laboratories, translated the Persian editions of textbooks on the basic theory of circuits and networks, electromagnetic fields and waves, and signals and systems, from which generations of Iranian electrical engineers have studied.</p>
<h2>Talk: Towards Future Quantum Internet</h2>
<p>The programme began at 9:30 with a special talk in the Garnet hall by Professor Jawad A. Salehi, full professor of electrical engineering at Sharif University of Technology. He dedicated the talk to Professor Jabehdar’s outstanding career and spoke about the quantum internet: a new generation of communication networks that works with qubits instead of bits and, relying on the principles of quantum mechanics, especially entanglement, moves information in an entirely different way.</p>
<p>The most important promise of this technology is communication that is secure by nature: any attempt to eavesdrop disturbs the quantum state itself and is revealed, which makes it very valuable for exchanging sensitive information. According to Professor Salehi, the quantum internet will in future connect quantum computers to each other and could transform computing and information technology.</p>
<h2>The ceremony</h2>
<p>The main ceremony began at 11 in the Kahroba hall. Dr. Ali Rostami, dean of the Faculty of Electrical and Computer Engineering, and Dr. Mohammad Taghi Aalami, president of the University of Tabriz, opened it. Then Dr. Ebrahim Asl Soleimani (University of Tehran), Professor Jawad A. Salehi and Dr. Forouhar Farzaneh (Sharif University of Technology), Dr. Seyed Hossein Hosseini (University of Tabriz) and Dr. Masoud Shafiee (Amirkabir University of Technology) spoke about the professor’s scholarly standing and character. Between the talks, films were shown about notable figures of Azerbaijan, including Hassan Roshdieh, Qatran Tabrizi, Shahriar, Parvin E’tesami and Jabbar Baghtcheban.</p>
<p>After a video about the professor’s life and work, Professor Jabehdar himself took the stage and spoke to the audience.</p>
<h2>In the professor’s words</h2>
<p>Professor Jabehdar spoke about the years when he returned to Iran. While studying in the United States, he had compared the electrical engineering curriculum there with Iran’s and chosen the courses and books whose introduction in Iran would help electrical engineering education move forward. After he returned, he introduced new courses and proposed a specific textbook for each. Because students wanted to read these books in Persian and there was no time to write new ones, he translated them himself; as he put it, this is why he has translated more books than he has written.</p>
<p>He also recalled how professors taught at the University of California, Berkeley: they wrote the key points of the lesson on the board and, in the middle of the class, suddenly asked a student a question whose answer was in those notes, so students had to pay attention the whole time. He liked this way of teaching very much and used it in his own classes.</p>
<p>The year he returned to Iran, he said, computers had not yet taken hold in the country. He started with the course “Introduction to Computers and Programming” and, straight away, with three other young people who had also just returned from the United States, began writing a book on computer programming. Published in 1973, it was the first computer programming book in Iran; students welcomed it, and it became the University of Tehran’s best-selling book.</p>
<p>The ceremony ended with the honouring of the professor and a group photo of the speakers and professors, and the professor then signed his books for students.</p>
<h2>Far beyond capacity</h2>
<p>The 280-seat Kahroba hall filled far beyond its capacity, and many professors, senior engineers, students and guests stood until the end. More than half of the 80-seat Garnet hall also filled to watch the live stream, and some people had to leave for lack of space.</p>
<p>See more photos in the <a href="/en/gallery/jabehdar-maralani-tribute-1405">album of the tribute to Professor Jabehdar</a>.</p>`,

  'what-is-raspberry-pi': `
<p>The Raspberry Pi is a single-board computer, known as a powerful engineering platform for developing and building smart systems. Unlike many control boards, it runs Linux-based operating systems and handles parallel processing, memory management and networking: features that bring it close to a real computing system.</p>
<h2>How it differs from Arduino and ESP32</h2>
<p>Compared with microcontroller boards such as the Arduino, which are mainly designed for simple real-time control of inputs and outputs, the Raspberry Pi has more processing power, more memory and a far wider range of software. And compared with boards such as the ESP32, which focus on wireless communication and low power use, the Raspberry Pi is a better fit for processing large amounts of data, image processing and running complex algorithms.</p>
<h2>Uses</h2>
<p>The Raspberry Pi plays an important role in advanced robotics (high-level control and decision-making), machine vision, artificial intelligence and machine learning, the Internet of Things, industrial automation and monitoring, smart embedded systems and university research. It is widely used for rapid prototyping and the early development of systems.</p>
<h2>Why it matters</h2>
<p>The Raspberry Pi matters in engineering because it lowers development costs, speeds up design and links theory to practice. That is why it has become one of engineers’ key tools in developing new technologies.</p>
<p>To learn it hands-on, see the branch’s <a href="/courses/raspberry-pi">Raspberry Pi course</a> (in Persian).</p>`,

  'resilient-cooling-talk-report': `
<p>A talk on resilient cooling by Dr. Ramin Rahif, who holds a PhD in architectural engineering from the University of Liège in Belgium, was held on Monday 22 December 2025 in the Yasham hall of the Faculty of Electrical and Computer Engineering, organised by the IEEE Student Branch at the University of Tabriz.</p>
<h2>Topics</h2>
<ul>
<li>Resilient cooling and why it matters for the buildings of the future</li>
<li>Thermal comfort and the risk of overheating</li>
<li>HVAC systems and assessing their performance</li>
<li>New design approaches in the face of climate change</li>
</ul>
<p>Part of the programme was interactive: the audience worked in groups on the scenarios presented.</p>
<h2>Meeting the branch</h2>
<p>Hosting Dr. Rahif in the IEEE branch room for a friendly conversation with members was one of the highlights of the event.</p>
<p>The IEEE Student Branch at the University of Tabriz thanks everyone who took part. See more photos in the <a href="/en/gallery/resilient-cooling-1404">Resilient Cooling talk album</a>.</p>`,

  'ieee-iran-section-top-branch-1405': `
<p>We are proud to announce that the IEEE Student Branch at the University of Tabriz was named one of Iran’s outstanding branches at the 23rd annual meeting of the IEEE Iran Section. The Outstanding Student Branch Award was presented to the branch’s representatives at the 16th IEEE Iran Section awards ceremony, on Wednesday 7 October 2026 at the ICT Research Institute.</p>
<p>This honour is more than a title: it is the result of the effort, drive, solidarity and perseverance of the whole IEEE University of Tabriz family, from the branch’s hard-working members and executive team to every student who helped build this path by taking part in, sharing ideas for and helping run its programmes, courses, workshops and scientific and student activities.</p>
<p>We congratulate every member of the IEEE University of Tabriz family on this success, and warmly thank our faculty advisors and everyone who has supported the branch along the way. Building on this experience, with more energy and drive, we hope to see broader activities, more innovative ideas and more valuable achievements ahead.</p>
<p>At the same ceremony, Dr. Jafar Sobhi, a faculty member of the University of Tabriz, received the <a href="/en/news/jafar-sobhi-top-entrepreneur-1405">Entrepreneurship Award</a>.</p>`,

  'jafar-sobhi-top-entrepreneur-1405': `
<p>The IEEE Student Branch at the University of Tabriz warmly congratulates <a href="https://www.linkedin.com/in/jafar-sobhi-4159b4176" rel="noopener noreferrer nofollow" target="_blank">Dr. Jafar Sobhi</a>, a faculty member of the University of Tabriz, on receiving the Entrepreneurship Award at the 16th IEEE Iran Section awards ceremony (the 23rd annual meeting of the IEEE Iran Section). The ceremony was held on Wednesday 7 October 2026 at the ICT Research Institute.</p>
<p>We wish him continued success.</p>
<p>At the same ceremony, the IEEE Student Branch at the University of Tabriz was also named <a href="/en/news/ieee-iran-section-top-branch-1405">one of Iran’s outstanding branches</a>.</p>`,
};

/** English description of an event content.ts has none for, by slug */
export const EVENT_DESCRIPTION_EN: Record<string, string> = {
  'resilient-cooling': `
<p>If you are interested in the future of cooling systems, energy efficiency, HVAC design and new ways of dealing with climate change, this talk is for you. It covers resilient cooling, thermal-comfort analysis, assessing the performance of HVAC systems and new design approaches.</p>
<h2>About the speaker</h2>
<p>Dr. Ramin Rahif holds a PhD in architectural engineering from the University of Liège, Belgium. His doctoral research was on the effects of climate change on low-energy houses: thermal comfort and the risk of overheating, the performance of HVAC systems, energy use and greenhouse gas emissions. He completed a master’s in mechanical engineering at Sapienza University of Rome, with a thesis on CFD simulation of car-park ventilation in fire scenarios, and holds a bachelor’s in mechanical engineering from the University of Tabriz.</p>
<p>He now works at Würth BeLux (Antwerp) as a Technical Key Account Manager, in technical support and the design and review of practical solutions for HVAC equipment, anchors and fasteners.</p>
<p>The talk was free and open to all students.</p>`,
  'pharma-automation': `
<p>As industrial technology advances, automation has become one of the pillars of the pharmaceutical industry. Smart control systems, automated equipment and new technologies on drug production lines play an important part in making products more precise and of higher quality, optimising production processes and reducing human error.</p>
<p>The seminar covered the uses of automation in the pharmaceutical industry, systems for controlling and monitoring production processes, new technologies, and the role of electrical engineering and instrumentation in making drug production lines smarter and better.</p>
<p>It was free and open to all students, with refreshments.</p>`,
};

/** English titles of each event's sessions, in order, by event slug */
export const SESSION_TITLES_EN: Record<string, string[]> = {
  'ieee-day-2025': ['IEEE Day celebration'],
  'jabehdar-maralani-tribute': ['Special talk: Towards Future Quantum Internet (Garnet hall)', 'Ceremony honouring Professor Jabehdar (Kahroba hall)'],
  'pharma-automation': ['Automation in the pharmaceutical industry'],
  'resilient-cooling': ['Resilient cooling'],
  yol: ['Part 1: The role of electrical engineers in industrial projects'],
};

/** English album titles content.ts has none for, and every album's photo captions in order, by album slug */
export const ALBUM_TITLE_EN: Record<string, string> = {
  'resilient-cooling-1404': 'Resilient Cooling talk, December 2025',
  'ieee-iran-section-awards-1405': 'IEEE Iran Section awards ceremony, October 2026',
};
export const CAPTIONS_EN: Record<string, string[]> = {
  'harekat-19-tabriz-1405': [
    'The exhibition hall of the university round of the 19th Harekat Festival',
    'The booth of the scientific associations of the Faculty of Electrical and Computer Engineering',
    'Visitors at the faculty’s booth',
    'Ivy, the interactive robot, next to the FOVA device',
    'The Computer Engineering Scientific Association’s webcam game',
  ],
  'ieee-day-2025': [
    'The talk introducing IEEE at the start of the celebration',
    'Guests at the IEEE Day celebration',
    'Khodapanah Hall during the IEEE Day celebration',
    'Cutting the cake for IEEE’s 141st anniversary',
    'A group photo at the end of the celebration',
  ],
  'ieee-iran-section-awards-1405': [
    'Receiving the Outstanding Student Branch Award at the 16th IEEE Iran Section awards ceremony',
    'Branch representatives and Dr. Jafar Sobhi with the Outstanding Branch and Entrepreneurship awards',
  ],
  'jabehdar-maralani-tribute-1405': [
    'Poster of the ceremony honouring Professor Parviz Jabehdar Maralani',
    'Poster of Professor Jawad A. Salehi’s talk: Towards Future Quantum Internet',
    'Welcoming guests at the faculty entrance',
    'Professor Jawad A. Salehi speaking in the Garnet hall',
    'Professor Jawad A. Salehi of Sharif University of Technology',
    'The audience at the quantum internet talk',
    'The Garnet hall during “Towards Future Quantum Internet”',
    'The Kahroba hall, far beyond capacity',
    'Professors, students and guests in the Kahroba hall',
    'The front rows of the Kahroba hall',
    'Dr. Ali Rostami, dean of the Faculty of Electrical and Computer Engineering',
    'Dr. Mohammad Taghi Aalami, president of the University of Tabriz',
    'The host of the ceremony',
    'Dr. Ebrahim Asl Soleimani of the University of Tehran',
    'Professor Jawad A. Salehi speaking at the ceremony',
    'Professors and guests at the ceremony',
    'Guests in the Kahroba hall',
    'Professor Parviz Jabehdar Maralani speaking',
    'The audience applauding',
    'A group photo of the speakers and professors after the ceremony',
    'Professor Jabehdar signing his books for students',
    'An interview with IRIB news on the sidelines of the ceremony',
    'A group photo of professors, faculty staff and the organising team',
  ],
  'resilient-cooling-1404': [
    'Dr. Ramin Rahif presenting',
    'The interactive part of the talk',
    'The audience in the Yasham hall',
    'Students at the talk',
    'A group photo at the end of the programme',
    'A group photo of the audience',
    'Dr. Rahif with branch members',
    'Dr. Rahif with the branch’s executive team',
    'Talking with Dr. Rahif in the IEEE branch room',
  ],
  'shab-elm-tabriz-1405': [
    'The IEEE Student Branch booth at the Science Night exhibition',
    'Showing the projects to visitors',
    'Visitors at the Science Night exhibition',
    'The booth team at the University of Tabriz Science Night',
  ],
  'yol-episode-1': [
    'Mr. Pouramiri, CEO of Ima Industrial Company, guest of the first YOL talk',
    'The start of “YOL | A Road to the Future”',
    'Khodapanah Hall at the first YOL talk',
    'A power engineer’s job: calculating a factory’s loads',
    'Control engineering: from process documents to control loops',
    'Talking with students',
    'The audience',
    'Introducing the IEEE Student Branch at the University of Tabriz',
    'The organisers with the guest',
    'A group photo with the guest',
  ],
};

/** English for every speaker the content files create, by Persian name */
export const SPEAKER_EN: Record<string, { fullNameEn: string; headlineEn: string; bioEn?: string }> = {
  'مهندس پورامیری': { fullNameEn: 'Mr. Pouramiri', headlineEn: 'CEO of Ima Industrial Company' },
  'دکتر جواد صالحی': {
    fullNameEn: 'Jawad A. Salehi',
    headlineEn: 'Full professor of electrical engineering, Sharif University of Technology',
    bioEn:
      'Member of technical staff in the applied research group of Bell Laboratories, full-time researcher at the Communication Sciences Institute of the University of Southern California, and visiting researcher at MIT’s Laboratory for Information and Decision Systems.',
  },
  'دکتر علی رستمی': {
    fullNameEn: 'Dr. Ali Rostami',
    headlineEn: 'Dean of the Faculty of Electrical and Computer Engineering, University of Tabriz',
    bioEn: 'Full professor, Department of Electronic Engineering, Faculty of Electrical and Computer Engineering, University of Tabriz.',
  },
  'دکتر محمدتقی اعلمی': {
    fullNameEn: 'Dr. Mohammad Taghi Aalami',
    headlineEn: 'President of the University of Tabriz',
    bioEn: 'Professor of civil engineering (water), University of Tabriz.',
  },
  'دکتر ابراهیم اصل سلیمانی': {
    fullNameEn: 'Dr. Ebrahim Asl Soleimani',
    headlineEn: 'Full professor, School of Electrical and Computer Engineering, University of Tehran',
  },
  'دکتر سید حسین حسینی': {
    fullNameEn: 'Dr. Seyed Hossein Hosseini',
    headlineEn: 'Full professor, Power Engineering Department, Faculty of Electrical and Computer Engineering, University of Tabriz',
  },
  'دکتر مسعود شفیعی': { fullNameEn: 'Dr. Masoud Shafiee', headlineEn: 'Full professor of electrical engineering, Amirkabir University of Technology' },
  'دکتر فروهر فرزانه': { fullNameEn: 'Dr. Forouhar Farzaneh', headlineEn: 'Full professor of electrical engineering, Sharif University of Technology' },
  'دکتر پرویز جبه‌دار مارالانی': {
    fullNameEn: 'Parviz Jabehdar Maralani',
    headlineEn: 'Full professor, School of Electrical and Computer Engineering, University of Tehran',
    bioEn:
      'Former member of technical staff at Bell Laboratories; translator of the Persian editions of textbooks on the basic theory of circuits and networks, electromagnetic fields and waves, and signals and systems.',
  },
  'دکتر رامین رهیف': {
    fullNameEn: 'Dr. Ramin Rahif',
    headlineEn: 'PhD in architectural engineering, University of Liège (Belgium); Technical Key Account Manager at Würth BeLux',
  },
  'دکتر علیرضا قاسملو': {
    fullNameEn: 'Dr. Alireza Ghasemlou',
    headlineEn: 'Head of machinery, electrical and industrial automation, Dana Pharmaceutical Company',
  },
  'دکتر سهیل شیخ احمدی': {
    fullNameEn: 'Dr. Soheil Sheikh Ahmadi',
    headlineEn: 'PhD in electrical engineering (control); CEO of Vira Fanavar Toural',
    bioEn:
      'PhD in electrical engineering, control. Head coach of the robotics team that won the RoboCup 2024 world championship in the Netherlands, representing Iran in the humanoid soccer robot league, and runner-up at RoboCup Iran Open 2024. CEO of Vira Fanavar Toural and coach of robotics teams in national and international competitions.',
  },
  'مهندس آریا قلی‌پور': { fullNameEn: 'Arya Gholipour', headlineEn: 'Biomedical engineering researcher and specialist' },
  'دکتر اصلان نوری مقدم': {
    fullNameEn: 'Dr. Aslan Nouri Moghaddam',
    headlineEn: 'Founder and vice-chair of the board, Fanavaran Rasta Electro Moham Vira',
    bioEn:
      'Selected for the Shahid Sayyad Shirazi and Shahid Ahmadi Roshan programmes of the Iran National Elites Foundation; founder and vice-chair of the board of Fanavaran Rasta Electro Moham Vira; 11 papers published in reputable journals.',
  },
  'مهندس رضا محسن‌زاده': {
    fullNameEn: 'Reza Mohsenzadeh',
    headlineEn: 'Industrial automation specialist; WorldSkills Medallion for Excellence',
    bioEn:
      'National silver medal in mechatronics at the National Skills Competition (1397 / 2018–19); national gold medal at the Beckhoff (Germany) industrial automation competition (1398 / 2019–20); national gold medal in mechatronics at the National Skills Competition (1400 / 2021–22); and a Medallion for Excellence at the WorldSkills Competition (1401 / 2022). Has automated more than 6 machines for Iran Khodro and more than 12 for Pars Zob Isfahan.',
  },
  'مهندس حسین محمودی فیل‌آبادی': {
    fullNameEn: 'Hossein Mahmoudi Filabadi',
    headlineEn: 'Industrial automation specialist and power engineer, working in oil and gas',
  },
  'گروه صنعتی و آموزشی پالس': { fullNameEn: 'Pulse Industrial & Training Group', headlineEn: 'Industrial electrics training centre in Tabriz (pulsetvt.com)' },
};

/** English names of the tags the posts use, by slug */
export const TAG_EN: Record<string, string> = {
  'ieee-day': 'IEEE Day',
  yol: 'YOL',
  career: 'Career paths',
  harekat: 'Harekat Festival',
  ivy: 'Ivy',
  fova: 'FOVA',
  'shab-elm': 'Science Night',
  jabehdar: 'Professor Jabehdar',
  'quantum-internet': 'Quantum internet',
  'engineering-facts': 'Engineering facts',
  'raspberry-pi': 'Raspberry Pi',
  talk: 'Talks',
  hvac: 'HVAC',
  'ieee-iran-section': 'IEEE Iran Section',
};

const SOON = '<p>The recorded video version will be published on this page soon; press “Notify me” to get a text message on the day it comes out.</p>';

/** English description, outcomes, prerequisites and syllabus of each course, by slug (sections and lessons in order) */
export const COURSE_EN: Record<string, { descriptionEn: string; outcomesEn?: string; prerequisitesEn?: string; sections: { titleEn: string; lessons: string[] }[] }> = {
  'matlab-for-electrical-engineering': {
    descriptionEn: `
<p>This project-based course takes you from the basics to advanced topics, so that you can use MATLAB and Simulink to analyse, simulate and design engineering systems. It starts with programming and visualisation, moves on to electrical engineering tools, Simulink and control systems, and ends with five final projects.</p>
<p>The course was taught live in autumn 2025 (15 sessions, from 6 November) with the RAMZ Scientific Association of the Faculty of Electrical and Computer Engineering, and its sessions were recorded.</p>
${SOON}`,
    outcomesEn: [
      'Working in MATLAB with matrices, functions and complex numbers',
      'Writing scripts and functions and working with data files',
      'Plotting graphs and signals in the time and frequency domains',
      'Signal analysis, filter design and circuit solving in MATLAB',
      'Modelling and simulating systems in Simulink',
      'Analysing control systems and designing PID controllers',
    ].join('\n'),
    sections: [
      {
        titleEn: 'MATLAB basics and the workspace',
        lessons: [
          'Introducing MATLAB and the main parts of its workspace',
          'Matrix and vector operations',
          'Variables, data types and paths',
          'Common maths functions in electrical engineering',
          'Complex numbers and plotting simple signals',
        ],
      },
      {
        titleEn: 'Programming in MATLAB',
        lessons: ['Scripts and functions', 'Control structures (if, for, while, switch)', 'Data input/output and files (txt, csv, excel, mat)', 'Debugging and optimising code'],
      },
      {
        titleEn: 'Visualisation and graphics',
        lessons: ['2-D and 3-D plots', 'Graphics settings (title, label, legend, grid, axis)', 'Plotting signals in the time and frequency domains'],
      },
      {
        titleEn: 'Electrical engineering tools in MATLAB',
        lessons: [
          'Signal and system analysis',
          'FFT, IFFT and Butterworth, Chebyshev and FIR/IIR filters',
          'Analysing and solving linear and non-linear circuits',
          'Nodal and mesh analysis, power and transient response',
        ],
      },
      {
        titleEn: 'Simulink',
        lessons: [
          'The environment and its blocks',
          'Building a model, connecting parts and setting simulation parameters',
          'Simulating linear and non-linear systems',
          'Control modelling and building subsystems',
        ],
      },
      {
        titleEn: 'Control systems',
        lessons: [
          'Transfer function and state-space modelling',
          'Step and frequency response',
          'Root locus, Bode and Nyquist',
          'Designing a PID controller',
          'Simulating the controller in Simulink',
        ],
      },
      {
        titleEn: 'Applications in each specialisation',
        lessons: [
          'Power: load flow, power system simulation, transient stability and Simscape Electrical',
          'Communications: sampling, modulation (AM, FM, PSK), digital filters and BER',
          'Electronics: simulating amplifier circuits, active filters and sensors',
        ],
      },
      {
        titleEn: 'Advanced applications',
        lessons: [
          'Designing a graphical user interface (GUI)',
          'Image and data processing',
          'Connecting MATLAB to hardware (Arduino and Raspberry Pi)',
          'Automatic code generation with MATLAB Coder',
        ],
      },
      {
        titleEn: 'Final projects',
        lessons: [
          'Designing a PID controller for a DC motor',
          'Simulating a digital filter in a communication system',
          'Analysing and controlling voltage in a small power grid',
          'ECG signal processing',
          'Designing a user interface for data monitoring',
        ],
      },
    ],
  },
  'linkedin-workshop': {
    descriptionEn: `
<p>If you are looking for better job opportunities, a stronger CV and professional connections, this workshop is the place to start: from building a professional profile to networking and creating content that gets you noticed.</p>
<p>Participants in the live course received a complete checklist and a 30-day content calendar with practical ideas.</p>
<p>The course was taught live in November–December 2025 (4 sessions) with the Computer Engineering and IT Scientific Association of the University of Tabriz and the Electrical Engineering Scientific Association of Kharazmi University, and its sessions were recorded.</p>
${SOON}`,
    outcomesEn: ['Building a professional LinkedIn profile', 'Targeted networking', 'Creating professional content and planning posts'].join('\n'),
    sections: [{ titleEn: 'Syllabus', lessons: ['Building a professional profile', 'Networking on LinkedIn', 'Creating professional content', 'A 30-day content calendar'] }],
  },
  'raspberry-pi': {
    descriptionEn: `
<p>The Raspberry Pi is a single-board computer that runs Linux, a good platform for data processing, image processing and running complex algorithms in smart systems. This course starts with the hardware and the Linux environment and moves on to hands-on projects in the Internet of Things, robotics, image processing and machine learning. To learn more, read <a href="/en/news/what-is-raspberry-pi">What is the Raspberry Pi?</a></p>
<p>The course was taught live in winter 2025–26 (10 sessions, from 1 January 2026), and its sessions were recorded.</p>
${SOON}`,
    sections: [
      { titleEn: 'Hardware and operating system', lessons: ['The hardware in full, and booting', 'Working with Linux, the terminal and networking'] },
      {
        titleEn: 'Programming and hardware',
        lessons: ['Programming in Python', 'Controlling inputs and outputs', 'Sensors, relays, motors and cameras', 'Communication interfaces'],
      },
      { titleEn: 'Projects', lessons: ['IoT, robotics, image processing and machine learning projects'] },
    ],
  },
  'ads-software': {
    descriptionEn: `
<p>This course is useful for students and anyone interested in power and communications: from the user interface and your first schematic to parametric sweeps and optimisation, advanced simulations, matching-network design and co-simulation, with hands-on exercises.</p>
<p>To follow along, have ADS installed on your computer.</p>
<p>The course was taught live in June–July 2025 (8 hours: 4 introductory and 4 advanced) with the Communications Scientific Association of the University of Tabriz, and its sessions were recorded.</p>
${SOON}`,
    sections: [
      {
        titleEn: 'Introductory',
        lessons: ['Introduction to ADS & Key Applications', 'ADS User Interface & Basic Setup', 'Creating Your First Schematic', 'Basic Circuit Simulation', 'Hands-On Exercise'],
      },
      {
        titleEn: 'Advanced',
        lessons: ['Parametric Sweeps & Optimization', 'Advanced Simulation Techniques', 'Matching Network Design', 'Introduction to Co-Simulation', 'Workshop Exercise'],
      },
    ],
  },
  'cst-introductory': {
    descriptionEn: `
<p>The introductory part of the CST course, for students and anyone interested in communications: from the user interface and the basic simulation workflow to designing a simple antenna, mesh and solver settings, parametric sweeps and displaying results. The path continues in the <a href="/courses/cst-advanced">advanced part</a> (in Persian).</p>
<p>To follow along, have CST Studio Suite installed on your computer.</p>
<p>The course was taught live in June–July 2025 with the Communications Scientific Association of the University of Tabriz, and its sessions were recorded.</p>
${SOON}`,
    prerequisitesEn: 'A basic understanding of antennas and microwave devices',
    sections: [
      {
        titleEn: 'Introductory',
        lessons: [
          'Welcome & Overview of CST Studio Suite',
          'User Interface & Navigation',
          'Basic Simulation Workflow',
          'Simple Antenna Design Example',
          'Mesh Generation & Solver Settings',
          'Parameter Sweeps & Optimization',
          'Post-Processing & Results Visualization',
          'Workshop Exercise',
        ],
      },
    ],
  },
  'cst-advanced': {
    descriptionEn: `
<p>The advanced part of the CST course, following the <a href="/courses/cst-introductory">introductory part</a> (in Persian): antenna and array design, 5G and millimetre-wave applications, best practices for fixing common errors, and a final project.</p>
<p>To follow along, have CST Studio Suite installed on your computer.</p>
<p>The course was taught live in June–July 2025 with the Communications Scientific Association of the University of Tabriz, and its sessions were recorded.</p>
${SOON}`,
    prerequisitesEn: 'The introductory part of the CST course, or familiarity with the basic CST simulation workflow',
    sections: [
      {
        titleEn: 'Advanced',
        lessons: ['Advanced Antenna & Array Design', 'Workshop Exercise', '5G & mmWave Applications', 'Troubleshooting Common Errors & Best Practices', 'Final Project & Q&A'],
      },
    ],
  },
  'plc-tia-portal-factory-io': {
    descriptionEn: `
<p>This course is useful for students and enthusiasts of every specialisation: what a PLC is and how industry uses it, working with TIA Portal and programming in Ladder and FBD, and practice on simulated production lines in Factory IO.</p>
<p>The course was taught live in June–July 2025 (20 hours) with the IEEE Student Branch at Sahand University of Technology, and its sessions were recorded.</p>
${SOON}`,
    sections: [
      {
        titleEn: 'Syllabus',
        lessons: [
          'What a PLC is and how industry uses it',
          'The TIA Portal environment and the PLCs it can program',
          'The Ladder and FBD programming languages',
          'Programming in LAD',
          'Timers and how to use them',
          'Counters and how to use them',
          'PLC memory types and sequential programming with memory bits',
          'Input signal types, and programming with analogue signals and sensors',
        ],
      },
    ],
  },
  'plc-industrial-projects': {
    descriptionEn: `
<p>A practical, industry-minded course taught by an automation specialist working in oil and gas: from the basics of PLCs and their hardware to memory and basic instructions, designing practical projects, an introduction to monitoring, and a real example of gas turbo-compressors.</p>
<p>The course was taught live in July–August 2026 (6 two-hour sessions), and its sessions were recorded.</p>
${SOON}`,
    sections: [
      {
        titleEn: 'Syllabus',
        lessons: [
          'PLC basics',
          'The hardware',
          'Starting PLC programming',
          'Memory and basic instructions',
          'Designing practical projects and an introduction to monitoring',
          'A real example: gas turbo-compressors',
        ],
      },
    ],
  },
  'industrial-electrical-panel-assembly': {
    descriptionEn: `
<p>A chance to learn practical industrial electrics, design control and power circuits and assemble electrical panels by hand, with the aim of getting into the job market. The course is run with <a href="https://pulsetvt.com/" rel="noopener noreferrer nofollow" target="_blank">Pulse Industrial &amp; Training Group</a>, in person at the Pulse training centre.</p>
<h2>Fee and discount</h2>
<p>The full fee is 18 million tomans; people referred by the IEEE Student Branch at the University of Tabriz get a 30 to 40 percent discount. Payment in instalments is possible.</p>
<h2>Certificates</h2>
<ul>
<li>Referral to the exam of the Technical and Vocational Training Organization, and its certificate if you pass</li>
<li>A certificate of attendance from the IEEE Student Branch at the University of Tabriz</li>
</ul>
<h2>Pre-registration</h2>
<p>The first step is pre-registration, with no payment. Once enough people have signed up, the start date, days and class times are set with the training centre, and you are told how to complete registration and pay. Class times are arranged with the students, with a break during exams.</p>
<p><strong>Address of the training centre:</strong> Tabriz, between Saat Square and Beheshti crossroads, past the Blood Transfusion Organization, opposite Kabud Bazaar, upstairs from Yaghout restaurant.</p>
<p>For questions, contact the branch’s support on Telegram (<span dir="ltr">@tabriz_ieee_admin</span>).</p>`,
    sections: [
      {
        titleEn: 'Part of the syllabus',
        lessons: [
          'Electrical panel equipment and components',
          'Designing control and power circuits',
          'Wiring and assembling an electrical panel by hand',
          'Starting electric motors and star-delta circuits',
          'Timers, relays, sensors and industrial controllers',
          'Capacitor bank panels and power-factor correction',
          'Reading drawings, and standards for building electrical panels',
          'Practical projects',
        ],
      },
    ],
  },
  'robotics-micropython': {
    descriptionEn: `
<p>From programming to building smart robots: this course is run by Vira Fanavar Toural of Tabriz together with the IEEE Student Branch at the University of Tabriz. It is project-based: it starts with programming in MicroPython and leads to a robotics project and an Internet of Things project.</p>
<p><strong>For:</strong> electrical and computer engineering students who entered university in 2025 or 2026 (1404 or 1405).</p>
<p><strong>Where:</strong> University of Tabriz Science and Technology Park (Vira Fanavar Toural, Tabriz).</p>
<p>The start date and fee will be announced soon; pre-register to be told.</p>`,
    sections: [{ titleEn: 'Syllabus', lessons: ['Programming in MicroPython', 'A hands-on robotics project', 'An Internet of Things (IoT) project'] }],
  },
};
