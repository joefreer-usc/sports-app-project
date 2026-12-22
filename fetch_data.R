# fetch_data.R
# Pulls sports data from free public APIs and saves it as JSON files in the data/ folder.
# GitHub Actions runs this on a schedule; the website reads the JSON files.

library(httr2)
library(jsonlite)

dir.create("data", showWarnings = FALSE)

`%||%` <- function(a, b) if (is.null(a)) b else a

# ---- helpers ---------------------------------------------------------------

get_json <- function(url) {
  request(url) |>
    req_user_agent("sports-hub personal project") |>
    req_retry(max_tries = 3) |>
    req_perform() |>
    resp_body_json()
}

# Save data/<name>.json, but only if the data actually changed.
# This keeps your repo history from filling up with identical updates.
save_if_changed <- function(name, payload) {
  path <- file.path("data", paste0(name, ".json"))
  new_data <- fromJSON(toJSON(payload, auto_unbox = TRUE, null = "null"),
                       simplifyVector = FALSE)

  if (file.exists(path)) {
    old_data <- tryCatch(fromJSON(path, simplifyVector = FALSE)$data,
                         error = function(e) NULL)
    if (identical(old_data, new_data)) {
      message(name, ": no change")
      return(invisible(FALSE))
    }
  }

  out <- list(
    updated = format(Sys.time(), tz = "UTC", "%Y-%m-%dT%H:%M:%SZ"),
    data = new_data
  )
  write_json(out, path, auto_unbox = TRUE, pretty = TRUE, null = "null")
  message(name, ": saved")
  invisible(TRUE)
}

# Run one section. If it fails, print the error and keep the old file.
run_section <- function(name, fn) {
  tryCatch(
    save_if_changed(name, fn()),
    error = function(e) message(name, ": FAILED - ", conditionMessage(e))
  )
}

# ---- F1 (Jolpica API, no key needed) ---------------------------------------

fetch_f1 <- function() {
  base <- "https://api.jolpi.ca/ergast/f1/current"

  flag_code <- function(nationality) {
    codes <- c(
      British="gb", Dutch="nl", Monegasque="mc", Australian="au", Spanish="es",
      Mexican="mx", Canadian="ca", German="de", French="fr", Italian="it",
      Japanese="jp", Thai="th", Chinese="cn", `New Zealander`="nz", American="us",
      Brazilian="br", Finnish="fi", Danish="dk", Belgian="be", Argentine="ar",
      Polish="pl", Russian="ru", Austrian="at", Swiss="ch", Swedish="se"
    )
    code <- unname(codes[nationality])
    if (length(code) == 0 || is.na(code)) "" else code
  }

  team_of <- function(x) {
    if (length(x) > 0) x[[1]]$name %||% "" else ""
  }

  # Driver standings
  d <- get_json(paste0(base, "/driverstandings/"))
  d_lists <- d$MRData$StandingsTable$StandingsLists
  drivers <- if (length(d_lists) > 0) {
    lapply(d_lists[[1]]$DriverStandings, function(r) list(
      position = as.integer(r$position %||% r$positionText),
      driverId = r$Driver$driverId %||% "",
      name     = paste(r$Driver$givenName, r$Driver$familyName),
      code     = r$Driver$code %||% "",
      number   = r$Driver$permanentNumber %||% "",
      nationality = r$Driver$nationality %||% "",
      flagCode = flag_code(r$Driver$nationality %||% ""),
      dateOfBirth = r$Driver$dateOfBirth %||% "",
      profileUrl = r$Driver$url %||% "",
      team     = team_of(r$Constructors),
      points   = as.numeric(r$points),
      wins     = as.integer(r$wins)
    ))
  } else list()

  # Constructor standings
  c <- get_json(paste0(base, "/constructorstandings/"))
  c_lists <- c$MRData$StandingsTable$StandingsLists
  constructors <- if (length(c_lists) > 0) {
    lapply(c_lists[[1]]$ConstructorStandings, function(r) list(
      position = as.integer(r$position %||% r$positionText),
      name     = r$Constructor$name,
      points   = as.numeric(r$points),
      wins     = as.integer(r$wins)
    ))
  } else list()

  # Season schedule (includes practice, qualifying and sprint session times)
  s <- get_json(paste0(base, "/"))
  season <- s$MRData$RaceTable$season %||% ""

  session_names <- list(
    FirstPractice    = "Practice 1",
    SecondPractice   = "Practice 2",
    ThirdPractice    = "Practice 3",
    SprintQualifying = "Sprint Qualifying",
    Sprint           = "Sprint",
    Qualifying       = "Qualifying"
  )
  sessions_of <- function(r) {
    out <- list()
    for (key in names(session_names)) {
      x <- r[[key]]
      if (!is.null(x)) {
        out[[length(out) + 1]] <- list(
          name = session_names[[key]],
          date = x$date %||% "",
          time = x$time %||% ""
        )
      }
    }
    out
  }

  # Track layout pictures come from OpenF1's list of race weekends.
  # If that request fails, the pictures are simply left out.
  meetings <- tryCatch(
    get_json(paste0("https://api.openf1.org/v1/meetings?year=", season)),
    error = function(e) { message("  openf1 meetings: ", conditionMessage(e)); list() }
  )
  meeting_for <- function(race_date) {
    day <- as.Date(race_date)
    for (m in meetings) {
      from <- as.Date(substr(m$date_start %||% "", 1, 10))
      to   <- as.Date(substr(m$date_end %||% "", 1, 10))
      if (!is.na(day) && !is.na(from) && !is.na(to) && day >= from && day <= to) {
        return(m)
      }
    }
    NULL
  }

  schedule <- lapply(s$MRData$RaceTable$Races, function(r) {
    meeting <- meeting_for(r$date)
    list(
      round      = as.integer(r$round),
      name       = r$raceName,
      circuit    = r$Circuit$circuitName,
      circuitUrl = r$Circuit$url %||% "",
      circuitId  = r$Circuit$circuitId %||% "",
      location   = paste(r$Circuit$Location$locality, r$Circuit$Location$country, sep = ", "),
      date       = r$date,
      time       = r$time %||% "",
      sessions   = sessions_of(r),
      meetingKey = meeting$meeting_key %||% 0L,
      circuitKey = meeting$circuit_key %||% 0L,
      image      = meeting$circuit_image %||% ""
    )
  })

  # Current official-style driver headshots and team colors from OpenF1.
  open_drivers <- tryCatch(
    get_json("https://api.openf1.org/v1/drivers?session_key=latest"),
    error = function(e) { message("  openf1 drivers: ", conditionMessage(e)); list() }
  )
  if (length(open_drivers) > 0 && length(drivers) > 0) {
    for (i in seq_along(drivers)) {
      code <- toupper(drivers[[i]]$code %||% "")
      number <- as.character(drivers[[i]]$number %||% "")
      matches <- Filter(function(x) {
        identical(toupper(x$name_acronym %||% ""), code) ||
          (nzchar(number) && identical(as.character(x$driver_number %||% ""), number))
      }, open_drivers)
      if (length(matches) > 0) {
        photo <- matches[[1]]
        drivers[[i]]$headshot <- gsub("/1col/", "/6col/", photo$headshot_url %||% "", fixed = TRUE)
        drivers[[i]]$teamColor <- photo$team_colour %||% ""
      } else {
        drivers[[i]]$headshot <- ""
        drivers[[i]]$teamColor <- ""
      }
    }
  }

  # Fetch each completed round separately. The combined /results feed reports
  # inconsistent pagination totals and can silently stop after about five
  # races; round-specific requests always return the complete classification.
  completed_rounds <- Filter(function(r) {
    date <- as.Date(r$date %||% NA_character_)
    !is.na(date) && date <= Sys.Date()
  }, schedule)
  all_races <- list()
  for (scheduled in completed_rounds) {
    round <- as.integer(scheduled$round %||% 0)
    if (round <= 0L) next
    page <- tryCatch(
      get_json(paste0(base, "/", round, "/results/")),
      error = function(e) { message("  f1 round ", round, " results: ", conditionMessage(e)); NULL }
    )
    races <- page$MRData$RaceTable$Races %||% list()
    if (length(races) > 0) all_races[[length(all_races) + 1L]] <- races[[1]]
    Sys.sleep(0.1)
  }
  driver_results <- list()
  for (race in all_races) {
    for (r in race$Results %||% list()) {
      id <- r$Driver$driverId %||% ""
      if (!nzchar(id)) next
      entry <- list(
        round = as.integer(race$round %||% 0),
        race = race$raceName %||% "",
        date = race$date %||% "",
        position = as.integer(r$position %||% 0),
        grid = as.integer(r$grid %||% 0),
        team = r$Constructor$name %||% "",
        result = r$Time$time %||% r$status %||% "",
        points = as.numeric(r$points %||% 0)
      )
      driver_results[[id]] <- c(driver_results[[id]] %||% list(), list(entry))
    }
  }

  # Most recent race result
  l <- get_json(paste0(base, "/last/results/"))
  races <- l$MRData$RaceTable$Races
  last_race <- if (length(races) > 0) {
    race <- races[[1]]
    list(
      round = as.integer(race$round %||% 0),
      name = race$raceName,
      date = race$date,
      results = lapply(race$Results, function(r) list(
        position = as.integer(r$position),
        driverId = r$Driver$driverId %||% "",
        name     = paste(r$Driver$givenName, r$Driver$familyName),
        nationality = r$Driver$nationality %||% "",
        flagCode = flag_code(r$Driver$nationality %||% ""),
        team     = r$Constructor$name %||% "",
        points   = as.numeric(r$points),
        result   = r$Time$time %||% r$status %||% ""
      ))
    )
  } else list(round = 0L, name = "", date = "", results = list())

  list(
    season = season,
    drivers = drivers,
    constructors = constructors,
    schedule = schedule,
    lastRace = last_race,
    driverResults = driver_results
  )
}

run_section("f1", fetch_f1)

# ---- F1 weekend sessions (practice, sprint and qualifying) -----------------
# Each race weekend gets a small file. Existing results are reused, so the
# five-minute workflow normally makes only one sessions request and downloads
# a classification only when a new session has finished.

fetch_f1_weekend <- function(season, race, old = NULL) {
  meeting_key <- as.integer(race$meetingKey %||% 0L)
  if (meeting_key <= 0L) return(NULL)
  sessions <- get_json(paste0("https://api.openf1.org/v1/sessions?meeting_key=", meeting_key))
  old_sessions <- old$sessions %||% list()
  old_by_key <- list()
  for (item in old_sessions) old_by_key[[as.character(item$sessionKey %||% "")]] <- item

  drivers <- get_json(paste0("https://api.openf1.org/v1/drivers?meeting_key=", meeting_key))
  driver_rows <- lapply(drivers, function(d) list(
    number = as.integer(d$driver_number %||% 0),
    code = d$name_acronym %||% "",
    name = d$full_name %||% d$broadcast_name %||% d$name_acronym %||% "Driver",
    team = d$team_name %||% "",
    teamColor = d$team_colour %||% ""
  ))

  output <- list()
  now <- Sys.time()
  for (s in sessions) {
    key <- as.character(s$session_key %||% "")
    end_text <- substr(s$date_end %||% "", 1, 19)
    end <- as.POSIXct(end_text, tz = "UTC", format = "%Y-%m-%dT%H:%M:%S")
    previous <- old_by_key[[key]]
    results <- previous$results %||% list()
    if (!is.na(end) && now > end && length(results) == 0) {
      results <- tryCatch(
        get_json(paste0("https://api.openf1.org/v1/session_result?session_key=", key)),
        error = function(e) { message("  f1 session ", key, ": ", conditionMessage(e)); list() }
      )
      Sys.sleep(0.15)
    }
    output[[length(output) + 1L]] <- list(
      sessionKey = as.integer(s$session_key %||% 0),
      name = s$session_name %||% s$session_type %||% "Session",
      type = s$session_type %||% "",
      dateStart = s$date_start %||% "",
      dateEnd = s$date_end %||% "",
      results = results
    )
  }
  list(season = season, round = race$round, name = race$name, meetingKey = meeting_key,
       drivers = driver_rows, sessions = output)
}

fetch_f1_weekend_files <- function(max_files = 3) {
  f1 <- fromJSON("data/f1.json", simplifyVector = FALSE)$data
  season <- f1$season %||% ""
  candidates <- rev(f1$schedule %||% list())
  handled <- 0L
  for (race in candidates) {
    if (handled >= max_files) break
    first_dates <- vapply(race$sessions %||% list(), function(x) x$date %||% "9999-12-31", character(1))
    first_date <- if (length(first_dates)) min(first_dates) else race$date %||% "9999-12-31"
    if (as.Date(first_date) > Sys.Date()) next
    name <- sprintf("f1_weekend_%s_%02d", season, as.integer(race$round %||% 0))
    path <- file.path("data", paste0(name, ".json"))
    old <- if (file.exists(path)) tryCatch(fromJSON(path, simplifyVector = FALSE)$data, error = function(e) NULL) else NULL
    race_end <- as.Date(race$date %||% NA_character_)
    complete <- !is.null(old) && !is.na(race_end) && Sys.Date() > race_end + 1
    if (complete) next
    handled <- handled + 1L
    tryCatch({
      payload <- fetch_f1_weekend(season, race, old)
      if (!is.null(payload)) save_if_changed(name, payload)
    }, error = function(e) message(name, ": FAILED - ", conditionMessage(e)))
  }
}

tryCatch(fetch_f1_weekend_files(), error = function(e) message("f1 weekend files: FAILED - ", conditionMessage(e)))

# ---- App-owned F1 circuit vectors ------------------------------------------
# Build one clean centreline from a representative timed lap. Sector colours
# use the lap's real S1/S2 timing splits; the browser renders the saved points
# as resolution-independent SVG rather than depending on a remote track image.

f1_time <- function(x) as.POSIXct(substr(x %||% "", 1, 23), tz = "UTC", format = "%Y-%m-%dT%H:%M:%OS")

fetch_f1_track <- function(race) {
  circuit_key <- as.integer(race$circuitKey %||% 0L)
  meeting_key <- as.integer(race$meetingKey %||% 0L)
  if (circuit_key <= 0L) return(NULL)
  sessions <- if (meeting_key > 0L) get_json(paste0("https://api.openf1.org/v1/sessions?meeting_key=", meeting_key)) else list()
  finished <- Filter(function(s) {
    end <- f1_time(s$date_end)
    !is.na(end) && Sys.time() > end && (s$session_name %||% "") %in% c("Race", "Qualifying", "Sprint")
  }, sessions)
  if (length(finished) == 0) {
    history <- get_json(paste0("https://api.openf1.org/v1/sessions?circuit_key=", circuit_key, "&session_name=Qualifying"))
    finished <- Filter(function(s) { end <- f1_time(s$date_end); !is.na(end) && Sys.time() > end }, history)
  }
  if (length(finished) == 0) return(NULL)
  session <- finished[[which.max(vapply(finished, function(s) as.numeric(f1_time(s$date_start)), numeric(1)))]]
  session_key <- as.integer(session$session_key %||% 0L)
  result <- get_json(paste0("https://api.openf1.org/v1/session_result?session_key=", session_key, "&position=1"))
  if (length(result) == 0) return(NULL)
  driver <- as.integer(result[[1]]$driver_number %||% 0L)
  laps <- get_json(paste0("https://api.openf1.org/v1/laps?session_key=", session_key, "&driver_number=", driver))
  valid <- Filter(function(lap) !is.null(lap$duration_lap) && !is.null(lap$duration_sector_1) &&
                    !is.null(lap$duration_sector_2) && nzchar(lap$date_start %||% ""), laps)
  if (length(valid) == 0) return(NULL)
  lap <- valid[[which.min(vapply(valid, function(x) as.numeric(x$duration_lap), numeric(1)))]]
  start <- lap$date_start
  finish <- format(f1_time(start) + as.numeric(lap$duration_lap) + 1, tz = "UTC", "%Y-%m-%dT%H:%M:%OS3Z")
  url <- paste0("https://api.openf1.org/v1/location?session_key=", session_key, "&driver_number=", driver,
                "&date%3E=", URLencode(start, reserved = TRUE), "&date%3C=", URLencode(finish, reserved = TRUE))
  loc <- get_json(url)
  if (length(loc) < 30) return(NULL)
  # Keep enough points for smooth corners without bloating the repository.
  step <- max(1L, floor(length(loc) / 450L))
  loc <- loc[seq(1, length(loc), by = step)]
  xs <- vapply(loc, function(p) as.numeric(p$x %||% 0), numeric(1))
  ys <- vapply(loc, function(p) as.numeric(p$y %||% 0), numeric(1))
  times <- vapply(loc, function(p) as.numeric(f1_time(p$date) - f1_time(start), units = "secs"), numeric(1))
  xr <- range(xs); yr <- range(ys)
  scale <- min(900 / max(1, diff(xr)), 650 / max(1, diff(yr)))
  nx <- 50 + (xs - xr[1]) * scale + (900 - diff(xr) * scale) / 2
  ny <- 50 + (yr[2] - ys) * scale + (650 - diff(yr) * scale) / 2
  split1 <- as.numeric(lap$duration_sector_1)
  split2 <- split1 + as.numeric(lap$duration_sector_2)
  sector_no <- ifelse(times <= split1, 1L, ifelse(times <= split2, 2L, 3L))
  sectors <- lapply(1:3, function(number) {
    idx <- which(sector_no == number)
    # Repeat the boundary point so coloured strokes meet without a visible gap.
    if (number > 1 && length(idx)) idx <- c(max(1, min(idx) - 1), idx)
    pts <- lapply(idx, function(i) list(round(nx[i], 1), round(ny[i], 1)))
    mid <- if (length(idx)) idx[[ceiling(length(idx) / 2)]] else 1L
    list(number = number, points = pts, label = list(round(nx[mid], 1), round(ny[mid], 1)))
  })
  list(circuitKey = circuit_key, circuit = race$circuit, sourceSession = session$session_name,
       sourceYear = session$year, sectors = sectors)
}

fetch_f1_track_files <- function(max_new = 1) {
  f1 <- fromJSON("data/f1.json", simplifyVector = FALSE)$data
  made <- 0L
  schedule <- f1$schedule %||% list()
  # The meetings endpoint can be temporarily empty or rate-limited. Sessions
  # carry the same keys, so match them to the calendar by race-week date.
  season_sessions <- tryCatch(
    get_json(paste0("https://api.openf1.org/v1/sessions?year=", f1$season)),
    error = function(e) { message("  f1 track session index: ", conditionMessage(e)); list() }
  )
  priority <- Filter(function(r) grepl("Madring|Barcelona", paste(r$circuit %||% "", r$name %||% ""), ignore.case = TRUE), schedule)
  others <- Filter(function(r) !grepl("Madring|Barcelona", paste(r$circuit %||% "", r$name %||% ""), ignore.case = TRUE), schedule)
  for (race in c(priority, others)) {
    if (made >= max_new) break
    if (as.integer(race$circuitKey %||% 0L) <= 0L || as.integer(race$meetingKey %||% 0L) <= 0L) {
      race_day <- as.Date(race$date %||% NA_character_)
      matches <- Filter(function(s) {
        session_day <- as.Date(substr(s$date_start %||% "", 1, 10))
        !is.na(race_day) && !is.na(session_day) && abs(as.numeric(session_day - race_day)) <= 4
      }, season_sessions)
      if (length(matches) > 0) {
        race$meetingKey <- matches[[1]]$meeting_key %||% 0L
        race$circuitKey <- matches[[1]]$circuit_key %||% 0L
      }
    }
    key <- as.integer(race$circuitKey %||% 0L)
    if (key <= 0L) { message("f1_track_", f1$season, "_", race$round, ": no session match yet"); next }
    name <- sprintf("f1_track_%s_%02d", f1$season, as.integer(race$round %||% 0))
    if (file.exists(file.path("data", paste0(name, ".json")))) next
    made <- made + 1L
    tryCatch({
      track <- fetch_f1_track(race)
      if (!is.null(track)) save_if_changed(name, track)
    }, error = function(e) message(name, ": FAILED - ", conditionMessage(e)))
  }
}

# Static SVG maps live in assets/tracks, so no telemetry track download runs here.

# ---- F1 per-race results and lap times --------------------------------------
# Finished races never change, so each one is saved once to its own file
# (data/f1_race_<season>_<round>.json). To stay polite to the free API, at most
# 3 new races are fetched per run, newest first, so older races fill in over time.

fetch_race_detail <- function(season, round, race_name, race_date) {
  base <- paste0("https://api.jolpi.ca/ergast/f1/", season, "/", round)

  res <- get_json(paste0(base, "/results/?limit=100"))
  rr <- res$MRData$RaceTable$Races
  if (length(rr) == 0) return(NULL)

  results <- lapply(rr[[1]]$Results, function(r) list(
    position = as.integer(r$position %||% 0),
    driverId = r$Driver$driverId %||% "",
    code     = r$Driver$code %||% "",
    name     = paste(r$Driver$givenName, r$Driver$familyName),
    nationality = r$Driver$nationality %||% "",
    team     = r$Constructor$name %||% "",
    grid     = as.integer(r$grid %||% 0),
    laps     = as.integer(r$laps %||% 0),
    result   = r$Time$time %||% r$status %||% "",
    points   = as.numeric(r$points %||% 0)
  ))

  # Lap timings come 100 at a time.
  pages <- list()
  offset <- 0
  total <- 1
  while (offset < total && length(pages) < 30) {
    Sys.sleep(0.3)
    d <- get_json(paste0(base, "/laps/?limit=100&offset=", offset))
    total <- as.integer(d$MRData$total %||% 0)
    pages[[length(pages) + 1]] <- d
    offset <- offset + 100
  }

  lap_no <- integer(0)
  drv <- character(0)
  tm <- character(0)
  ps <- integer(0)
  for (d in pages) {
    races <- d$MRData$RaceTable$Races
    if (length(races) == 0) next
    for (lp in races[[1]]$Laps) {
      n <- as.integer(lp$number)
      for (t in lp$Timings) {
        lap_no <- c(lap_no, n)
        drv <- c(drv, t$driverId %||% "")
        tm <- c(tm, t$time %||% "")
        ps <- c(ps, as.integer(t$position %||% 0))
      }
    }
  }

  # One entry per driver, in finishing order, with a time for each lap they completed.
  laps <- list()
  for (r in results) {
    idx <- which(drv == r$driverId)
    if (length(idx) == 0) next
    last_lap <- max(lap_no[idx])
    times <- rep("", last_lap)
    pos <- rep(0L, last_lap)
    times[lap_no[idx]] <- tm[idx]
    pos[lap_no[idx]] <- ps[idx]
    laps[[length(laps) + 1]] <- list(
      driverId  = r$driverId,
      code      = r$code,
      name      = r$name,
      times     = as.list(times),
      positions = as.list(pos)
    )
  }

  list(
    season = season,
    round = as.integer(round),
    name = race_name,
    date = race_date,
    results = results,
    laps = laps
  )
}

fetch_race_files <- function(max_new = 3) {
  f1 <- fromJSON("data/f1.json", simplifyVector = FALSE)$data
  season <- f1$season
  if (is.null(season) || !nzchar(season)) return(invisible())

  tried <- 0
  for (race in rev(f1$schedule)) {
    if (tried >= max_new) break

    clock <- if (nzchar(race$time %||% "")) sub("Z$", "", race$time) else "00:00:00"
    start <- as.POSIXct(paste(race$date, clock), tz = "UTC", format = "%Y-%m-%d %H:%M:%S")
    if (is.na(start) || Sys.time() < start + 3 * 3600) next   # not finished yet

    name <- sprintf("f1_race_%s_%02d", season, race$round)
    if (file.exists(file.path("data", paste0(name, ".json")))) next

    tried <- tried + 1
    tryCatch({
      payload <- fetch_race_detail(season, race$round, race$name, race$date)
      if (is.null(payload)) {
        message(name, ": no results yet")
      } else if (length(payload$laps) == 0 && Sys.time() < start + 48 * 3600) {
        # Lap data can arrive a little after the race, so try again next time.
        message(name, ": lap times not available yet")
      } else {
        save_if_changed(name, payload)
      }
    }, error = function(e) message(name, ": FAILED - ", conditionMessage(e)))
  }
}

tryCatch(fetch_race_files(), error = function(e) message("f1 race files: FAILED - ", conditionMessage(e)))

# ---- ESPN (NFL, NBA, MLB, college football; unofficial API, no key) --------

espn_site <- "https://site.api.espn.com/apis/site/v2/sports/"
espn_v2   <- "https://site.api.espn.com/apis/v2/sports/"

# A numeric ESPN team ID survives across the directory, schedules and score
# cards. Older rankings sometimes omit it but include a UID or numeric crest.
espn_team_id <- function(team, fallback = "", logo = "") {
  for (candidate in c(team$id %||% "", fallback)) {
    id <- as.character(candidate)
    if (grepl("^[0-9]+$", id)) return(id)
  }
  uid <- team$uid %||% ""
  if (grepl("(?:^|~)t:[0-9]+(?:~|$)", uid, perl = TRUE)) {
    return(sub("^.*(?:^|~)t:([0-9]+)(?:~.*)?$", "\\1", uid, perl = TRUE))
  }
  crest <- "/i/teamlogos/ncaa/[^?#]+/([0-9]+)(?:_[a-z]+)?\\.png(?:[?#].*)?$"
  if (grepl(crest, logo, perl = TRUE, ignore.case = TRUE)) {
    return(sub(paste0("^.*", crest), "\\1", logo, perl = TRUE, ignore.case = TRUE))
  }
  ""
}

# One game -> a small, flat record the website can display.
parse_event <- function(e, pro_board = FALSE) {
  comp <- e$competitions[[1]]

  side <- function(which) {
    cs <- Filter(function(x) identical(x$homeAway, which), comp$competitors)
    if (length(cs) == 0) {
      return(list(id = "", name = "", abbr = "", logo = "", score = "", record = "", rank = 0L, winner = FALSE))
    }
    x <- cs[[1]]
    rec <- if (length(x$records) > 0) x$records[[1]]$summary %||% "" else ""
    rank <- suppressWarnings(as.integer(x$curatedRank$current %||% 0))
    if (is.na(rank) || rank < 1 || rank > 25) rank <- 0L
    logos <- x$team$logos %||% list()
    logo <- x$team$logo %||% ""
    if (!nzchar(logo) && length(logos) > 0) logo <- logos[[1]]$href %||% ""
    result <- list(
      id     = espn_team_id(x$team, fallback = x$id %||% "", logo = logo),
      name   = x$team$displayName %||% x$team$name %||% "",
      abbr   = x$team$abbreviation %||% "",
      logo   = logo,
      score  = as.character(x$score %||% ""),
      record = rec,
      rank   = rank,
      winner = isTRUE(x$winner)
    )
    if (pro_board) {
      result$shortName <- x$team$shortDisplayName %||% x$team$name %||% ""
      result$periods <- lapply(head(x$linescores %||% list(), 6L), function(line) {
        line$displayValue %||% line$value %||% ""
      })
    }
    result
  }

  result <- list(
    id     = as.character(e$id %||% ""),
    date   = e$date %||% "",
    state  = e$status$type$state %||% "",
    detail = e$status$type$shortDetail %||% e$status$type$detail %||% "",
    away   = side("away"),
    home   = side("home")
  )
  if (pro_board) {
    result$venue <- comp$venue$fullName %||% ""
    address <- comp$venue$address %||% list()
    parts <- c(address$city, address$state)
    result$city <- paste(parts[nzchar(parts)], collapse = ", ")
    odds <- if (length(comp$odds)) comp$odds[[1]] else list()
    result$spread <- odds$details %||% ""
    result$total <- odds$overUnder %||% ""
  }
  result
}

fetch_scores <- function(sport_path, query = "", offsets = NULL, extra = "") {
  get_games <- function(q) {
    d <- get_json(paste0(espn_site, sport_path, "/scoreboard", q))
    events <- d$events
    if (is.null(events) && length(d$leagues) > 0) events <- d$leagues[[1]]$events
    games <- lapply(events %||% list(), function(e) {
      tryCatch(parse_event(e, pro_board = sport_path %in% c("football/nfl", "basketball/nba")), error = function(err) NULL)
    })
    Filter(Negate(is.null), games)
  }

  # Daily sports (NBA, MLB): ask for one day at a time, e.g. offsets c(-1, 0, 1, 2)
  # means yesterday through two days ahead. ESPN rejects a range in a single request.
  if (!is.null(offsets)) {
    all_games <- list()
    ok <- 0
    for (off in offsets) {
      q <- paste0("?dates=", format(Sys.Date() + off, "%Y%m%d"), extra)
      g <- tryCatch({
        r <- get_games(q)
        ok <- ok + 1
        r
      }, error = function(e) {
        message("  ", sport_path, " ", q, ": ", conditionMessage(e))
        list()
      })
      all_games <- c(all_games, g)
    }
    if (ok == 0) stop("every day request failed")
    # Offseason or no games in this window: ask for ESPN's default day, which is
    # the next day with games, so the tab shows what's coming up.
    if (length(all_games) == 0) {
      all_games <- tryCatch(
        get_games(if (nzchar(extra)) paste0("?", sub("^&", "", extra)) else ""),
        error = function(e) list()
      )
    }
    ids <- vapply(all_games, function(x) x$id, character(1))
    return(list(games = all_games[!duplicated(ids)]))
  }

  games <- get_games(query)
  # If a filtered request comes back empty, fall back to the plain scoreboard.
  if (length(games) == 0 && nzchar(query) && !grepl("dates=", query, fixed = TRUE)) {
    games <- get_games("")
  }
  list(games = games)
}

# Standings: ESPN nests teams under conferences / divisions, so walk the tree.
stat_of <- function(stats, nm) {
  for (s in stats) if (identical(s$name, nm)) return(s)
  NULL
}

parse_entry <- function(en) {
  st <- en$stats %||% list()
  w <- stat_of(st, "wins")
  l <- stat_of(st, "losses")
  t <- stat_of(st, "ties")
  overall <- stat_of(st, "overall")
  pct <- stat_of(st, "winPercent")
  gb <- stat_of(st, "gamesBehind")
  strk <- stat_of(st, "streak")
  last_ten <- stat_of(st, "lastTen") %||% stat_of(st, "last10")
  team_id <- as.character(en$team$id %||% "")
  direct_logo <- en$team$logo %||% ""
  team_logos <- en$team$logos %||% list()
  logo <- if (nzchar(direct_logo)) direct_logo else if (length(team_logos) > 0) team_logos[[1]]$href %||% "" else ""

  record <- if (!is.null(overall)) {
    overall$displayValue %||% overall$summary %||% ""
  } else if (!is.null(w) && !is.null(l)) {
    r <- paste(w$displayValue, l$displayValue, sep = "-")
    if (!is.null(t) && !identical(t$displayValue, "0")) r <- paste(r, t$displayValue, sep = "-")
    r
  } else ""

  list(
    id     = team_id,
    name   = en$team$displayName %||% en$team$name %||% "",
    abbr   = en$team$abbreviation %||% "",
    logo   = logo,
    record = record,
    pct    = pct$displayValue %||% "",
    gb     = gb$displayValue %||% "",
    streak = strk$displayValue %||% "",
    lastTen = last_ten$displayValue %||% last_ten$summary %||% "",
    note   = en$note$description %||% "",
    sort   = as.numeric(pct$value %||% 0)
  )
}

collect_groups <- function(node, skip_parents = FALSE) {
  groups <- list()
  entries <- node$standings$entries
  # With division-level standings, a conference can also carry its own team list;
  # skip it so each team only appears once, under its division.
  if (skip_parents && length(node$children %||% list()) > 0) entries <- NULL
  if (length(entries) > 0) {
    teams <- lapply(entries, parse_entry)
    teams <- teams[order(-vapply(teams, function(x) x$sort, numeric(1)))]
    teams <- lapply(teams, function(x) { x$sort <- NULL; x })
    groups[[length(groups) + 1]] <- list(name = node$name %||% "", teams = teams)
  }
  for (ch in node$children %||% list()) groups <- c(groups, collect_groups(ch, skip_parents))
  groups
}

# level = 3 asks ESPN for divisions (AFC East, NFC North, ...) instead of whole conferences.
fetch_standings <- function(sport_path, level = NULL) {
  q <- if (is.null(level)) "" else paste0("?level=", level)
  d <- get_json(paste0(espn_v2, sport_path, "/standings", q))
  season <- tryCatch(d$children[[1]]$standings$seasonDisplayName, error = function(e) NULL) %||%
    tryCatch(d$children[[1]]$children[[1]]$standings$seasonDisplayName, error = function(e) NULL) %||%
    tryCatch(as.character(d$children[[1]]$children[[1]]$standings$season), error = function(e) NULL)
  list(season = season %||% "", groups = collect_groups(d, skip_parents = !is.null(level)))
}

nfl_regular_season <- function() {
  now <- as.POSIXlt(Sys.time(), tz = "America/Los_Angeles")
  now$year + 1900L - as.integer(now$mon < 2)
}

fetch_nfl_standings <- function() {
  season <- nfl_regular_season()
  base <- paste0(espn_v2, "football/nfl/standings?season=", season)
  for (query in c("&type=by-division", "&level=3")) {
    result <- tryCatch(get_json(paste0(base, query)), error = function(e) NULL)
    if (is.null(result)) next
    # Keep ESPN's division order (including its tiebreakers).
    groups <- list()
    walk <- function(node) {
      name <- node$name %||% ""
      entries <- node$standings$entries %||% list()
      if (grepl("^(AFC|NFC) (East|North|South|West)$", name) && length(entries) == 4L) {
        groups[[name]] <<- list(name = name, teams = lapply(entries, function(entry) {
          team <- parse_entry(entry)
          team$sort <- NULL
          team
        }))
      }
      for (child in node$children %||% list()) walk(child)
    }
    walk(result)
    ids <- unlist(lapply(groups, function(group) lapply(group$teams, function(team) team$abbr)), use.names = FALSE)
    if (length(groups) == 8L && length(unique(ids[nzchar(ids)])) == 32L) {
      return(list(season = as.character(season), groups = unname(groups[order(names(groups))])))
    }
  }
  stop("No complete 32-team division standings returned; keeping previous standings")
}

fetch_pro_player_leaders <- function(league, sport, season, aliases, core_ids) {
  core <- paste0("https://sports.core.api.espn.com/v2/sports/", sport, "/leagues/", league)
  payload <- get_json(paste0(core, "/seasons/", season, "/types/2/leaders"))
  index <- get_json(paste0(espn_site, sport, "/", league, "/teams?limit=50"))
  teams <- lapply(index$sports[[1]]$leagues[[1]]$teams, function(wrapper) wrapper$team)
  abbr <- setNames(vapply(teams, function(team) team$abbreviation %||% "", ""), vapply(teams, function(team) as.character(team$id %||% ""), ""))
  ids <- names(aliases)
  previous <- tryCatch(fromJSON(file.path("data", paste0(league, "_leaders.json")), simplifyVector = FALSE)$data, error = function(err) NULL)
  out <- setNames(vector("list", length(ids)), ids)
  athletes <- new.env(parent = emptyenv())
  for (category in payload$categories %||% list()) {
    source <- category$name %||% ""
    title <- tolower(category$displayName %||% "")
    title_alias <- switch(title, "points per game" = "avgPoints", "rebounds per game" = "avgRebounds",
      "assists per game" = "avgAssists", "steals per game" = "avgSteals", "blocks per game" = "avgBlocks",
      "3-pointers made per game" = "avgThreePointFieldGoalsMade", "")
    keys <- ids[vapply(aliases, function(names) source %in% names || (league == "nba" && title_alias %in% names), logical(1))]
    if (!length(keys)) next
    key <- keys[[1]]
    rows <- lapply(head(category$leaders %||% list(), 5L), function(row) {
      ref <- row$athlete[["$ref"]] %||% ""
      teamRef <- row$team[["$ref"]] %||% ""
      id <- sub("^.*/athletes/([0-9]+).*$", "\\1", ref)
      teamId <- sub("^.*/teams/([0-9]+).*$", "\\1", teamRef)
      if (!grepl("^[0-9]+$", id)) return(NULL)
      if (!exists(id, envir = athletes, inherits = FALSE)) {
        athlete <- tryCatch(get_json(paste0(core, "/seasons/", season, "/athletes/", id)), error = function(err) NULL)
        if (is.null(athlete)) return(NULL)
        assign(id, athlete, envir = athletes)
      }
      athlete <- get(id, envir = athletes, inherits = FALSE)
      name <- athlete$displayName %||% athlete$fullName %||% athlete$shortName %||% ""
      value <- suppressWarnings(as.numeric(row$value %||% NA))
      if (!nzchar(name) || !is.finite(value)) return(NULL)
      list(id = id, name = name, abbr = if (teamId %in% names(abbr)) unname(abbr[[teamId]]) else "", value = value,
           displayValue = row$displayValue %||% as.character(value),
           headshot = paste0("https://a.espncdn.com/i/headshots/", league, "/players/full/", id, ".png"))
    })
    rows <- Filter(Negate(is.null), rows)
    if (length(rows) > 0L) out[[key]] <- rows
  }
  if (identical(as.character(previous$season), as.character(season))) {
    for (key in ids) {
      prior <- previous$categories[[key]]
      if (!length(out[[key]]) || (key %in% core_ids && length(out[[key]]) < 5L)) {
        if (length(prior)) out[[key]] <- prior
      }
    }
  }
  if (all(lengths(out[core_ids]) < 1L) || (league == "nfl" && any(lengths(out[core_ids]) < 5L))) {
    stop("Player leader feed is incomplete; keeping previous leaderboards")
  }
  list(season = season, categories = out)
}

fetch_nfl_player_leaders <- function() {
  core <- c("passingYards", "rushingYards", "receivingYards")
  ids <- c(core, "passingTouchdowns", "rushingTouchdowns", "receivingTouchdowns", "receptions")
  fetch_pro_player_leaders("nfl", "football", nfl_regular_season(), setNames(as.list(ids), ids), core)
}

nba_season_year <- function() {
  as.integer(format(Sys.Date(), "%Y")) + as.integer(as.integer(format(Sys.Date(), "%m")) >= 7L)
}

fetch_nba_player_leaders <- function() {
  aliases <- list(points = c("avgPoints", "pointsPerGame"),
    rebounds = c("avgRebounds", "reboundsPerGame"), assists = c("avgAssists", "assistsPerGame"),
    threes = c("avgThreePointFieldGoalsMade", "threePointFieldGoalsMadePerGame", "threePointersMadePerGame"),
    steals = c("avgSteals", "stealsPerGame"), blocks = c("avgBlocks", "blocksPerGame"))
  fetch_pro_player_leaders("nba", "basketball", nba_season_year(), aliases, c("points", "rebounds", "assists"))
}

# College football and basketball: the AP Top 25 poll.
fetch_rankings <- function(sport_path) {
  d <- get_json(paste0(espn_site, sport_path, "/rankings"))
  polls <- d$rankings
  if (length(polls) == 0) return(list(name = "", teams = list()))
  p <- polls[[1]]
  list(
    name = p$name %||% "Top 25",
    teams = lapply(p$ranks, function(r) {
      logo <- r$team$logo %||% tryCatch(r$team$logos[[1]]$href, error = function(e) NULL) %||% ""
      list(
        rank     = as.integer(r$current %||% 0),
        previous = as.integer(r$previous %||% 0),
        name     = r$team$location %||% r$team$nickname %||% "",
        abbr     = r$team$abbreviation %||% "",
        id       = espn_team_id(r$team, logo = logo),
        logo     = logo,
        record   = r$recordSummary %||% ""
      )
    })
  )
}

# College has hundreds of programs. Keep a compact discoverable directory,
# then fetch only the schedule and roster of a team that someone opens.
refresh_college_team_catalog <- function(file_name, sport_path, hours = 24) {
  path <- file.path("data", paste0(file_name, ".json"))
  previous <- if (file.exists(path)) {
    tryCatch(fromJSON(path, simplifyVector = FALSE), error = function(e) NULL)
  } else NULL
  stamp <- as.POSIXct(previous$updated %||% NA_character_, format = "%Y-%m-%dT%H:%M:%SZ", tz = "UTC")
  age <- as.numeric(difftime(Sys.time(), stamp, units = "hours"))
  # A separate refresh timestamp avoids re-requesting an unchanged directory
  # on every scoreboard run; each successful refresh occurs at most daily.
  if (length(previous$data$teams %||% list()) >= 200L && is.finite(age) && age >= 0 && age < hours) {
    return(invisible(FALSE))
  }

  index <- get_json(paste0(espn_site, sport_path, "/teams?groups=50&limit=1000"))
  wrappers <- tryCatch(index$sports[[1]]$leagues[[1]]$teams, error = function(e) NULL) %||% list()
  teams <- lapply(wrappers, function(wrapper) {
    team <- wrapper$team %||% wrapper
    list(
      id = as.character(team$id %||% ""),
      abbr = team$abbreviation %||% "",
      name = team$displayName %||% team$name %||% "",
      shortName = team$shortDisplayName %||% team$location %||% "",
      logo = team$logo %||% tryCatch(team$logos[[1]]$href, error = function(e) NULL) %||% "",
      color = team$color %||% "",
      alternateColor = team$alternateColor %||% ""
    )
  })
  teams <- Filter(function(team) grepl("^[0-9]+$", team$id) && nzchar(team$name), teams)
  ids <- vapply(teams, function(team) team$id, character(1))
  teams <- teams[!duplicated(ids)]
  if (length(teams) < max(200L, ceiling(length(previous$data$teams %||% list()) * 0.85))) {
    stop("ESPN returned an incomplete college basketball team directory")
  }
  teams <- teams[order(vapply(teams, function(team) tolower(team$name), character(1)), method = "radix")]
  out <- list(updated = format(Sys.time(), tz = "UTC", "%Y-%m-%dT%H:%M:%SZ"), data = list(teams = teams))
  write_json(out, path, auto_unbox = TRUE, null = "null")
  message(file_name, ": saved ", length(teams), " teams")
  invisible(TRUE)
}

# NBA and MLB play almost every day, so ask for yesterday through two days ahead.
# NFL and college football default to the current week.
day_offsets <- c(-1, 0, 1, 2)

run_section("nfl",           function() fetch_scores("football/nfl"))
run_section("nfl_standings", fetch_nfl_standings)
run_section("nfl_leaders", fetch_nfl_player_leaders)

run_section("nba",           function() fetch_scores("basketball/nba", offsets = day_offsets))
run_section("nba_standings", function() fetch_standings("basketball/nba"))
run_section("nba_leaders", fetch_nba_player_leaders)

run_section("mlb",           function() fetch_scores("baseball/mlb", offsets = day_offsets))
run_section("mlb_standings", function() fetch_standings("baseball/mlb", level = 3))

run_section("cfb",           function() fetch_scores("football/college-football", "?groups=80&limit=200"))
run_section("cfb_rankings",  function() fetch_rankings("football/college-football"))

# College basketball (men's and women's): Division I games only, one day at a time.
# Before the season starts this falls back to the first day with games.
cbb_extra <- "&groups=50&limit=400"

run_section("cbb",           function() fetch_scores("basketball/mens-college-basketball", offsets = day_offsets, extra = cbb_extra))
run_section("cbb_rankings",  function() fetch_rankings("basketball/mens-college-basketball"))

run_section("wcbb",          function() fetch_scores("basketball/womens-college-basketball", offsets = day_offsets, extra = cbb_extra))
run_section("wcbb_rankings", function() fetch_rankings("basketball/womens-college-basketball"))

for (league in c(cbb = "mens-college-basketball", wcbb = "womens-college-basketball")) {
  file_name <- if (league == "mens-college-basketball") "cbb_teams" else "wcbb_teams"
  tryCatch(refresh_college_team_catalog(file_name, paste0("basketball/", league)),
           error = function(e) message(file_name, ": FAILED - ", conditionMessage(e)))
}

# ---- Soccer: Premier League and Champions League (ESPN, no key) -------------
# Matches are spread out (weekends plus a few midweek nights), so look at the
# last 3 days and the next 4, one day at a time.

soccer_stat <- function(stats, nm) {
  s <- stat_of(stats, nm)
  if (is.null(s)) return("")
  as.character(s$displayValue %||% s$value %||% "")
}

parse_soccer_entry <- function(en) {
  st <- en$stats %||% list()
  rank <- suppressWarnings(as.integer(soccer_stat(st, "rank")))
  if (length(rank) == 0 || is.na(rank)) rank <- 0L
  team_id <- as.character(en$team$id %||% "")
  direct_logo <- en$team$logo %||% ""
  team_logos <- en$team$logos %||% list()
  crest <- if (nzchar(direct_logo)) direct_logo else if (length(team_logos) > 0) team_logos[[1]]$href %||% "" else ""
  if (!nzchar(crest) && nzchar(team_id)) crest <- paste0("https://a.espncdn.com/i/teamlogos/soccer/500/", team_id, ".png")
  list(
    rank   = rank,
    id     = team_id,
    name   = en$team$displayName %||% en$team$name %||% "",
    abbr   = en$team$abbreviation %||% "",
    logo   = crest,
    played = soccer_stat(st, "gamesPlayed"),
    won    = soccer_stat(st, "wins"),
    drawn  = soccer_stat(st, "ties"),
    lost   = soccer_stat(st, "losses"),
    gd     = soccer_stat(st, "pointDifferential"),
    gf     = soccer_stat(st, "pointsFor"),
    ga     = soccer_stat(st, "pointsAgainst"),
    pts    = soccer_stat(st, "points"),
    note   = en$note$description %||% ""
  )
}

collect_soccer_groups <- function(node) {
  groups <- list()
  entries <- node$standings$entries
  if (length(entries) > 0) {
    teams <- lapply(entries, parse_soccer_entry)
    ord <- order(vapply(teams, function(x) if (x$rank > 0) x$rank else 999L, integer(1)))
    groups[[length(groups) + 1]] <- list(name = node$name %||% "", teams = teams[ord])
  }
  for (ch in node$children %||% list()) groups <- c(groups, collect_soccer_groups(ch))
  groups
}

fetch_soccer_table <- function(sport_path) {
  d <- get_json(paste0(espn_v2, sport_path, "/standings"))
  season <- tryCatch(d$children[[1]]$standings$seasonDisplayName, error = function(e) NULL) %||%
    tryCatch(d$children[[1]]$name, error = function(e) NULL)
  list(season = season %||% "", groups = collect_soccer_groups(d))
}

soccer_offsets <- -3:4

run_section("epl",       function() fetch_scores("soccer/eng.1", offsets = soccer_offsets))
run_section("epl_table", function() fetch_soccer_table("soccer/eng.1"))

run_section("ucl",       function() fetch_scores("soccer/uefa.champions", offsets = soccer_offsets))
run_section("ucl_table", function() fetch_soccer_table("soccer/uefa.champions"))

run_section("laliga",       function() fetch_scores("soccer/esp.1", offsets = soccer_offsets))
run_section("laliga_table", function() fetch_soccer_table("soccer/esp.1"))

# ---- PGA Tour golf (ESPN, no key) --------------------------------------------
# Shows the current (or next) tournament's leaderboard plus the season schedule.

fetch_golf <- function() {
  sb <- get_json(paste0(espn_site, "golf/pga/scoreboard"))

  cal <- sb$leagues[[1]]$calendar %||% list()
  schedule <- lapply(cal, function(c) list(
    id    = as.character(c$id %||% ""),
    name  = c$label %||% "",
    start = c$startDate %||% "",
    end   = c$endDate %||% ""
  ))

  if (length(sb$events) == 0) return(list(event = NULL, players = list(), schedule = schedule))

  ev <- sb$events[[1]]
  comp <- ev$competitions[[1]]
  event <- list(
    id     = as.character(ev$id %||% ""),
    name   = ev$name %||% ev$shortName %||% "",
    start  = ev$date %||% "",
    end    = ev$endDate %||% "",
    state  = ev$status$type$state %||% "",
    detail = comp$status$type$detail %||% ev$status$type$description %||% "",
    round  = as.integer(comp$status$period %||% 0),
    season = as.integer(ev$season$year %||% sb$season$year %||% as.integer(format(Sys.Date(), "%Y")))
  )

  # The scoreboard has no players until a tournament is close to starting, and the
  # leaderboard address below has them, so try that first and keep the other as a backup.
  lb <- tryCatch(
    get_json(paste0("https://site.web.api.espn.com/apis/site/v2/sports/golf/leaderboard?league=pga&event=", event$id)),
    error = function(e) { message("  golf leaderboard: ", conditionMessage(e)); NULL }
  )
  comps <- lb$events[[1]]$competitions[[1]]$competitors %||% comp$competitors %||% list()

  to_par <- function(x) {
    for (s in x$statistics %||% list()) {
      if (identical(s$name, "scoreToPar")) return(as.character(s$displayValue %||% ""))
    }
    sc <- x$score
    if (is.list(sc)) as.character(sc$displayValue %||% "") else as.character(sc %||% "")
  }

  headshot_url <- function(athlete) {
    image <- athlete$headshot %||% ""
    if (is.list(image)) as.character(image$href %||% "") else as.character(image)
  }

  players <- lapply(comps, function(x) list(
    id      = as.character(x$athlete$id %||% x$id %||% ""),
    pos     = x$status$position$displayName %||% "",
    name    = x$athlete$displayName %||% x$athlete$shortName %||% "",
    country = x$athlete$flag$alt %||% "",
    headshot = headshot_url(x$athlete),
    status  = x$status$type$shortDetail %||% x$status$type$description %||% x$status$displayValue %||% "",
    toPar   = to_par(x),
    thru    = x$status$displayValue %||% "",
    rounds  = lapply(x$linescores %||% list(), function(l) as.character(l$displayValue %||% "")),
    order   = as.integer(x$sortOrder %||% 9999)
  ))
  if (length(players) > 1) {
    players <- players[order(vapply(players, function(p) p$order, integer(1)))]
  }
  players <- lapply(players, function(p) { p$order <- NULL; p })

  # Estimate the round-two cut from the 65th-place two-round score (ties stay
  # together). Some events use different/no-cut rules, so this is explicitly
  # labelled projected until ESPN marks players as CUT.
  cut_line <- ""
  cut_official <- any(vapply(players, function(p) grepl("cut", p$status, ignore.case = TRUE), logical(1)))
  if (event$round >= 2L) {
    score_number <- function(value) {
      value <- trimws(as.character(value %||% ""))
      if (!nzchar(value)) return(NA_real_)
      if (toupper(value) %in% c("E", "EVEN")) return(0)
      suppressWarnings(as.numeric(gsub("\\+", "", value)))
    }
    two_round <- vapply(players, function(p) length(p$rounds) >= 2L, logical(1))
    scores <- vapply(players[two_round], function(p) score_number(p$toPar), numeric(1))
    scores <- sort(scores[is.finite(scores)])
    if (length(scores) >= 65L) {
      value <- scores[[65L]]
      cut_line <- if (value == 0) "E" else if (value > 0) paste0("+", value) else as.character(value)
    }
  }
  event$cutLine <- cut_line
  event$cutOfficial <- cut_official

  list(event = event, players = players, schedule = schedule)
}

run_section("golf", fetch_golf)

# ---- NFL team pages --------------------------------------------------------
# Browsers can be blocked from reading some ESPN team endpoints directly.
# Build one local cache for all 32 teams instead. Refresh at most every three hours
# rather than on every score update, to keep requests reasonable.

nfl_team_cache_is_fresh <- function(hours = 3) {
  path <- file.path("data", "nfl_teams.json")
  if (!file.exists(path)) return(FALSE)
  cached <- tryCatch(fromJSON(path, simplifyVector = FALSE), error = function(e) NULL)
  stamp <- cached$updated %||% NULL
  if (is.null(stamp)) return(FALSE)
  entries <- cached$data$teams %||% list()
  if (length(entries) != 32L ||
      as.integer(cached$data$season %||% 0) != nfl_regular_season() ||
      !all(vapply(entries, function(x) length(x$stats$splits$categories %||% list()) > 0L, logical(1)))) return(FALSE)
  then <- as.POSIXct(stamp, format = "%Y-%m-%dT%H:%M:%SZ", tz = "UTC")
  !is.na(then) && as.numeric(difftime(Sys.time(), then, units = "hours")) < hours
}

fetch_nfl_team_cache <- function() {
  if (nfl_team_cache_is_fresh()) {
    message("nfl_teams: cache is still fresh")
    return(invisible(FALSE))
  }

  safe_json <- function(url) {
    tryCatch(get_json(url), error = function(e) {
      message("  nfl team request failed: ", conditionMessage(e))
      NULL
    })
  }

  index <- get_json(paste0(espn_site, "football/nfl/teams?limit=50"))
  wrappers <- index$sports[[1]]$leagues[[1]]$teams %||% list()
  season <- nfl_regular_season()
  previous <- tryCatch(fromJSON("data/nfl_teams.json", simplifyVector = FALSE)$data,
                       error = function(e) NULL)
  teams_out <- list()

  for (wrapper in wrappers) {
    team <- wrapper$team %||% wrapper
    id <- as.character(team$id %||% "")
    abbr <- toupper(team$abbreviation %||% "")
    if (!nzchar(id) || !nzchar(abbr)) next
    message("  nfl team page: ", abbr)

    schedule <- safe_json(paste0(espn_site, "football/nfl/teams/", id,
                                 "/schedule?season=", season))
    stats <- safe_json(paste0("https://sports.core.api.espn.com/v2/sports/football/leagues/nfl/seasons/",
                              season, "/types/2/teams/", id, "/statistics"))
    depth <- safe_json(paste0("https://sports.core.api.espn.com/v2/sports/football/leagues/nfl/seasons/",
                              season, "/teams/", id, "/depthcharts"))
    roster <- safe_json(paste0(espn_site, "football/nfl/teams/", id, "/roster"))
    prior <- if (as.integer(previous$season %||% 0) == season) previous$teams[[abbr]] else NULL

    if (!is.null(schedule$team)) {
      team$recordSummary <- schedule$team$recordSummary %||% ""
      team$standingSummary <- schedule$team$standingSummary %||% team$standingSummary %||% ""
      team$logo <- schedule$team$logo %||% team$logo %||% ""
    }
    if (!length(stats$splits$categories %||% list())) stats <- prior$stats
    teams_out[[abbr]] <- list(team = team, schedule = schedule %||% prior$schedule, stats = stats,
                              depth = depth %||% prior$depth, roster = roster %||% prior$roster,
                              leaders = prior$leaders)
  }

  if (length(teams_out) != 32L || !all(vapply(teams_out, function(x) length(x$stats$splits$categories %||% list()) > 0L, logical(1)))) {
    stop("NFL team statistics incomplete; keeping previous cache")
  }
  out <- list(
    updated = format(Sys.time(), tz = "UTC", "%Y-%m-%dT%H:%M:%SZ"),
    data = list(season = season, teams = teams_out)
  )
  write_json(out, file.path("data", "nfl_teams.json"), auto_unbox = TRUE,
             pretty = FALSE, null = "null")
  message("nfl_teams: saved ", length(teams_out), " teams")
  invisible(TRUE)
}

tryCatch(fetch_nfl_team_cache(), error = function(e) message("nfl_teams: FAILED - ", conditionMessage(e)))

# ---- NBA team pages --------------------------------------------------------
# Like NFL profiles, NBA profiles use a local cache so GitHub Pages visitors
# are not dependent on cross-origin ESPN requests from their browsers.

nba_team_cache_is_fresh <- function(hours = 12) {
  path <- file.path("data", "nba_teams.json")
  if (!file.exists(path)) return(FALSE)
  cached <- tryCatch(fromJSON(path, simplifyVector = FALSE), error = function(e) NULL)
  stamp <- cached$updated %||% NULL
  if (is.null(stamp)) return(FALSE)
  entries <- cached$data$teams %||% list()
  # Force one refresh when upgrading an older cache that has no depth data.
  if (!length(entries) || !any(vapply(entries, function(x) !is.null(x$depth) || !is.null(x$roster), logical(1)))) return(FALSE)
  then <- as.POSIXct(stamp, format = "%Y-%m-%dT%H:%M:%SZ", tz = "UTC")
  !is.na(then) && as.numeric(difftime(Sys.time(), then, units = "hours")) < hours
}

fetch_nba_team_cache <- function() {
  if (nba_team_cache_is_fresh()) {
    message("nba_teams: cache is still fresh")
    return(invisible(FALSE))
  }

  safe_json <- function(url) {
    tryCatch(get_json(url), error = function(e) {
      message("  nba team request failed: ", conditionMessage(e))
      NULL
    })
  }

  index <- get_json(paste0(espn_site, "basketball/nba/teams?limit=50"))
  wrappers <- index$sports[[1]]$leagues[[1]]$teams %||% list()
  year <- as.integer(format(Sys.Date(), "%Y"))
  month <- as.integer(format(Sys.Date(), "%m"))
  # ESPN names an NBA season by the calendar year in which the Finals occur.
  season <- if (month >= 7L) year + 1L else year
  teams_out <- list()

  for (wrapper in wrappers) {
    team <- wrapper$team %||% wrapper
    id <- as.character(team$id %||% "")
    abbr <- toupper(team$abbreviation %||% "")
    if (!nzchar(id) || !nzchar(abbr)) next
    message("  nba team page: ", abbr)

    schedule <- safe_json(paste0(espn_site, "basketball/nba/teams/", id,
                                 "/schedule?season=", season))
    stats <- safe_json(paste0("https://sports.core.api.espn.com/v2/sports/basketball/leagues/nba/seasons/",
                              season, "/types/2/teams/", id, "/statistics"))
    depth <- safe_json(paste0("https://sports.core.api.espn.com/v2/sports/basketball/leagues/nba/seasons/",
                              season, "/teams/", id, "/depthcharts"))
    roster <- safe_json(paste0(espn_site, "basketball/nba/teams/", id, "/roster"))

    if (!is.null(schedule$team)) {
      team$recordSummary <- schedule$team$recordSummary %||% ""
      team$standingSummary <- schedule$team$standingSummary %||% team$standingSummary %||% ""
      team$logo <- schedule$team$logo %||% team$logo %||% ""
    }
    teams_out[[abbr]] <- list(team = team, schedule = schedule, stats = stats,
                              depth = depth, roster = roster)
  }

  if (length(teams_out) == 0) stop("ESPN returned no NBA teams")
  out <- list(
    updated = format(Sys.time(), tz = "UTC", "%Y-%m-%dT%H:%M:%SZ"),
    data = list(season = season, teams = teams_out)
  )
  write_json(out, file.path("data", "nba_teams.json"), auto_unbox = TRUE,
             pretty = FALSE, null = "null")
  message("nba_teams: saved ", length(teams_out), " teams")
  invisible(TRUE)
}

tryCatch(fetch_nba_team_cache(), error = function(e) message("nba_teams: FAILED - ", conditionMessage(e)))
