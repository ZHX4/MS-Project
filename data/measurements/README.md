# Recording sheets

These sheets are empty: nothing has been measured on campus yet. To replace an assumption by a measurement:

1. Fill the sheet (times as `HH:MM:SS`), one line per observation.
2. Put the new value in `data/params.yaml` with `source: measured`.
3. Run `reproduce.bat` (or `make all`).

The most useful measurements, in this order:

1. `attendance.csv`: students present in ten lectures. Attendance is the assumption that changes the results most.
2. `main_entrance.csv`: people in and out every 5 minutes, 7:30 to 8:30 and 10:45 to 11:15.
3. `garden.csv`: people in the garden every 15 minutes during one day.
4. `kiosk.csv`: 30 sales timed at a break, plus the number of sellers.
5. `rooms.csv`: number of seats of each room, with its block and floor.

Two more numbers are worth writing down on the way: the minutes on foot from the main stairs to the agronomy building, and the width of the corridor from the hall to blocks B and C.
