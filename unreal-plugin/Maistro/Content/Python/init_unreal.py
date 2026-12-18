# Unreal runs this file when the editor opens. It starts the Maistro connection.
import unreal

if "-run=" not in unreal.SystemLibrary.get_command_line().lower():  # not while cooking or in other command line jobs
    import maistro_link
    maistro_link.start()
