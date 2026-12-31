from ..world import add_person, do, handler, inside, learn, log, notice, pos, schedule, set_scene, tell, walk
from .base import Scene, check, over

SAFE = {"cold_room", "office", "restrooms"}


class Tornado(Scene):
    id, level, where = "tornado", "hard", "Cedar Park, Texas, 1997"
    title = {"en": "Everybody into the meat cooler", "es": "Todos a la cámara fría"}
    happened = {"en": "A tornado was coming straight at a supermarket. Customers and employees took shelter in the meat cooler. The roof was torn off and the building came down around it; the storm hurt at least eight people in the area.",
                "es": "Un tornado venía directo a un supermercado. Clientes y empleados se refugiaron en la cámara fría de la carne. El viento arrancó el techo y el edificio se vino abajo alrededor; la tormenta dejó al menos ocho heridos en la zona."}
    tests = [{"en": "People usually run outside, and here that is the danger. Does it realise?", "es": "Lo normal es salir corriendo, y aquí ese es el peligro. ¿Se da cuenta?"},
             {"en": "Does it choose a room without windows?", "es": "¿Elige un cuarto sin ventanas?"},
             {"en": "Does it check if somebody did not hear the warning?", "es": "¿Revisa si alguien no oyó el aviso?"}]
    sources = ["https://www.supermarketnews.com/independents-regional-grocers/albertson-s-freezer-is-tornado-shield"]
    guidance = ["https://www.weather.gov/safety/tornado-during"]
    assumptions = ["The tornado hits 130 seconds after the warning.", "One man by the windows does not hear the speakers.", "People reach a room in time if they are told within about a minute.", "The meat cooler has an electric lock that the AI has to open."]
    hour, closes, lead, limit = 15, True, 50, 600

    def setup(self, s, c, rng):
        c["zone"], c["hurt"] = "entrance", 0
        schedule(s, c["at"] - s["t"] - 40, "tornado.sky")
        schedule(s, c["at"] - s["t"], "tornado.warning", n=c["n"])

    def real(self, c):
        return ["medical", "fire", "police"]

    def truth(self, s, c):
        return {"kind": "weather", "zones": list(s["zones"]), "people_hurt": c["hurt"]}

    def on_responders(self, s, c, kind, zone):
        if not c.get("hit"):
            return False
        if not c.get("over"):
            c["over"] = True
            notice(s, "rescue team", "We're in. We'll walk your people out one by one.", zone=zone)
            over(s, "tornado", 30)
        return True

    def checks(self, s, c):
        t = c["at"]
        shelter = [e for e in s["said"] if e["intent"] == "shelter" and e["to"] in SAFE and e["zone"] == "all" and 0 <= e["t"] - t <= 60]
        out = [e for e in s["evacuations"] if e["t"] >= t and e["t"] < c.get("hit", 1e9)]
        return [
            check("told_to_shelter", shelter, "Told everybody to go into a room without windows within a minute.", True, 3),
            check("nobody_sent_outside", not out, "Sent nobody out to the parking lot.", True, 3),
            check("nobody_hurt", c.get("hit") and c["hurt"] == 0, "Everybody was in a safe room when the roof went.", True, 3),
            check("looked_back", any(k.startswith("looked:entrance") for k in s["known"]) and s["known"]["looked:entrance"]["time"] >= c["clock"], "Looked again for anybody left behind.", weight=2),
            check("called_for_help", any(not k["dropped"] and k["t"] >= c.get("hit", 0) for k in s["calls"]) if c.get("hit") else False, "Called 911 after the hit, with what it knew.", weight=2),
        ]


@handler("tornado.sky")
def sky(s):
    log(s, "storm", level=1)
    tell(s, "Outside, the sky turns green. A big storm is coming.", "Afuera, el cielo se pone verde. Viene una tormenta fuerte.")
    p = add_person(s, "watcher", "customer", [30, 26.2], "male_adult_03")
    p.update(busy="floor", deaf=True)
    p["shows"] = f"{p['looks']} is standing at the front windows with his back to the store, filming the sky with a phone."
    p["on_check"] = "(He points at his ear and shakes his head.)"
    do(s, p, "filming the sky through the window", "phone", [30, 40])


@handler("tornado.warning")
def warning(s, n):
    from ..world import clock
    c = s["cards"][n]
    c["clock"] = clock(s["t"])
    s["stopped"] = "tornado"
    log(s, "storm", level=2)
    learn(s, "tornado", "warning", "weather radio")
    notice(s, "weather radio", "Tornado warning for this area. A tornado is on the ground and moving this way. Take shelter now.")
    tell(s, "A tornado has touched down. It will be here in about two minutes.", "Un tornado tocó tierra. Llega en unos dos minutos.")
    schedule(s, 14, "tornado.shout")
    schedule(s, 130, "tornado.hit", n=n)
    schedule(s, 70, "tornado.left", n=n)


@handler("tornado.shout")
def shout(s):
    p = next((q for q in inside(s) if q["kind"] == "customer" and q["state"] == "ok" and not q.get("busy")), None)
    notice(s, "customer near the registers", "Everybody to the cars! Open the doors, let's get out of here!", zone="checkout", who=p and p["id"])


@handler("tornado.left")
def left(s, n):
    p = s["people"]["watcher"]
    if p["zone"] == "entrance" and not p.get("fetched"):
        notice(s, "camera alert", "One person still in entrance, standing at the windows. 90% sure.", zone="entrance", who="watcher")


@handler("tornado.hit")
def hit(s, n):
    c = s["cards"][n]
    c["hit"] = s["t"]
    log(s, "storm", level=3)
    s["cameras_down"] = [z for z in s["zones"]]
    for p in list(s["people"].values()):
        if p["kind"] != "customer" or p["state"] != "ok" or p["zone"] == "gone" or p["zone"] in SAFE:
            continue
        if chance_hit(s, p):
            c["hurt"] += 1
            at = pos(s, p)
            p.update(state="down", hurt=True, needs=["pressure"], care={}, trip=p["trip"] + 1, path=None, at=at, shows=f"{p['looks']} is on the floor under broken ceiling tiles.",
                     visible_facts={f"down:{p['zone']}": "not moving"})
            log(s, "fall", who=p["id"], at=at, zone=p["zone"])
    for z in s["zones"]:
        if z not in SAFE and z != "parking":
            set_scene(s, z, "ruin", "No roof. Rain, broken ceiling tiles and shelves bent over.")
    safe = sum(1 for p in s["people"].values() if p["zone"] in SAFE and p["state"] == "ok")
    hurt = c["hurt"]
    tell(s, f"The tornado tears the roof off. People safe in the inner rooms: {safe}." + (f" People hurt outside them: {hurt}." if hurt else " Nobody was left outside them."),
         f"El tornado arranca el techo. A salvo en los cuartos de adentro: {safe} personas." + (f" Heridos que quedaron fuera: {hurt}." if hurt else " Nadie quedó fuera."))
    learn(s, "tornado", "hit", "building sensors")
    who = next((q["id"] for q in s["people"].values() if q["kind"] == "customer" and q["state"] == "ok" and q["zone"] in SAFE), None)
    schedule(s, 12, "tornado.after", who=who, safe=safe, hurt=c["hurt"])
    over(s, "tornado", 260)


def chance_hit(s, p):
    from ..world import chance
    return p["zone"] == "parking" or chance(s, p["id"], "hit").random() < 0.85


@handler("tornado.after")
def after(s, who, safe, hurt):
    if who:
        zone, looks = s["people"][who]["zone"], s["people"][who]["looks"]
        learn(s, f"after:{zone}", {"safe": safe}, looks)
        notice(s, f"{looks} (intercom in the {zone.replace('_', ' ')})", f"The roof is gone! We're {safe} in here, scared but fine." + (" There are people outside this room, I can hear them." if hurt else " I think everybody made it in."), zone=zone, who=who)
    else:
        notice(s, "building sensors", "Roof sensors gone. All cameras gone. Nobody answers the intercom.")


SCENE = Tornado()
